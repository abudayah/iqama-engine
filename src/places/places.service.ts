import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

export interface PlacePredictionDto {
  placeId: string;
  name: string;
  secondaryText: string;
  description: string;
}

export interface PlaceDetailsDto {
  placeId: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  websiteUrl: string | null;
}

interface GoogleAutocompleteSuggestion {
  placePrediction?: {
    placeId?: string;
    text?: { text?: string };
    structuredFormat?: {
      mainText?: { text?: string };
      secondaryText?: { text?: string };
    };
  };
}

interface GoogleAutocompleteResponse {
  suggestions?: GoogleAutocompleteSuggestion[];
}

interface GooglePlaceDetailsResponse {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  websiteUri?: string;
}

const PLACES_AUTOCOMPLETE_URL =
  'https://places.googleapis.com/v1/places:autocomplete';
const PLACES_DETAILS_BASE_URL = 'https://places.googleapis.com/v1/places/';
const PLACE_ID_RE = /^[A-Za-z0-9_-]{3,256}$/;

const DEFAULT_REGION_CODES = ['ca'];
const DEFAULT_BC_RECTANGLE = {
  low: { latitude: 48.3, longitude: -139.06 },
  high: { latitude: 60.0, longitude: -114.05 },
};

function resolveRegionCodes(): string[] | undefined {
  const raw = process.env.GOOGLE_PLACES_REGION_CODES?.trim();
  if (!raw) return DEFAULT_REGION_CODES;
  if (raw.toLowerCase() === 'none' || raw.toLowerCase() === 'all') {
    return undefined;
  }
  const codes = raw
    .split(',')
    .map((c) => c.trim().toLowerCase())
    .filter((c) => /^[a-z]{2}$/.test(c))
    .slice(0, 5);
  return codes.length > 0 ? codes : DEFAULT_REGION_CODES;
}

function resolveBoundsRectangle():
  | {
      low: { latitude: number; longitude: number };
      high: { latitude: number; longitude: number };
    }
  | undefined {
  const raw = process.env.GOOGLE_PLACES_BOUNDS?.trim();
  if (!raw) return DEFAULT_BC_RECTANGLE;
  if (raw.toLowerCase() === 'none' || raw.toLowerCase() === 'all') {
    return undefined;
  }
  const parts = raw.split(',').map((p) => Number(p.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    return DEFAULT_BC_RECTANGLE;
  }
  const [lowLat, lowLng, highLat, highLng] = parts as [
    number,
    number,
    number,
    number,
  ];
  return {
    low: { latitude: lowLat, longitude: lowLng },
    high: { latitude: highLat, longitude: highLng },
  };
}

@Injectable()
export class PlacesService {
  private requireApiKey(): string {
    const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
    if (!key) {
      throw new ServiceUnavailableException(
        'Google Places search is not configured',
      );
    }
    return key;
  }

  private throwUpstreamError(status: number, context: string): never {
    if (status === 404) {
      throw new NotFoundException('Place not found');
    }
    if (status === 403 || status === 429 || status >= 500) {
      throw new ServiceUnavailableException(
        `Google Places ${context} is temporarily unavailable (HTTP ${status})`,
      );
    }
    throw new BadGatewayException(
      `Google Places ${context} failed (HTTP ${status})`,
    );
  }

  async autocomplete(
    query: string,
    sessionToken?: string,
  ): Promise<{ predictions: PlacePredictionDto[] }> {
    const apiKey = this.requireApiKey();
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      return { predictions: [] };
    }

    const includedRegionCodes = resolveRegionCodes();
    const rectangle = resolveBoundsRectangle();

    const res = await fetch(PLACES_AUTOCOMPLETE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat.mainText.text,suggestions.placePrediction.structuredFormat.secondaryText.text',
      },
      body: JSON.stringify({
        input: trimmed,
        ...(sessionToken?.trim() ? { sessionToken: sessionToken.trim() } : {}),
        ...(includedRegionCodes ? { includedRegionCodes } : {}),
        ...(rectangle ? { locationRestriction: { rectangle } } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      this.throwUpstreamError(res.status, 'autocomplete');
    }

    const data = (await res.json()) as GoogleAutocompleteResponse;
    const predictions: PlacePredictionDto[] = [];

    for (const item of data.suggestions ?? []) {
      const pred = item.placePrediction;
      const placeId = pred?.placeId?.trim();
      if (!placeId) continue;
      const description = pred?.text?.text?.trim() ?? '';
      const name =
        pred?.structuredFormat?.mainText?.text?.trim() ||
        description.split(',')[0]?.trim() ||
        trimmed;
      const secondaryText =
        pred?.structuredFormat?.secondaryText?.text?.trim() ?? '';

      predictions.push({
        placeId,
        name,
        secondaryText,
        description:
          description || [name, secondaryText].filter(Boolean).join(', '),
      });
    }

    return { predictions };
  }

  async getDetails(
    placeId: string,
    sessionToken?: string,
  ): Promise<PlaceDetailsDto> {
    const apiKey = this.requireApiKey();
    const trimmedId = placeId.trim();
    if (!PLACE_ID_RE.test(trimmedId)) {
      throw new BadRequestException('Invalid placeId');
    }

    const qs = sessionToken?.trim()
      ? `?sessionToken=${encodeURIComponent(sessionToken.trim())}`
      : '';
    const url = `${PLACES_DETAILS_BASE_URL}${encodeURIComponent(trimmedId)}${qs}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'id,displayName,formattedAddress,location,websiteUri',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      this.throwUpstreamError(res.status, 'details');
    }

    const data = (await res.json()) as GooglePlaceDetailsResponse;
    const lat = data.location?.latitude;
    const lng = data.location?.longitude;
    if (
      typeof lat !== 'number' ||
      !Number.isFinite(lat) ||
      typeof lng !== 'number' ||
      !Number.isFinite(lng)
    ) {
      throw new BadGatewayException(
        'Google Places details response is missing coordinates',
      );
    }

    return {
      placeId: data.id?.trim() || trimmedId,
      name: data.displayName?.text?.trim() ?? '',
      address: data.formattedAddress?.trim() ?? '',
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      websiteUrl: data.websiteUri?.trim() || null,
    };
  }
}
