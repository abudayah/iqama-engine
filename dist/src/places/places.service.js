"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlacesService = void 0;
const common_1 = require("@nestjs/common");
const PLACES_AUTOCOMPLETE_URL = 'https://places.googleapis.com/v1/places:autocomplete';
const PLACES_DETAILS_BASE_URL = 'https://places.googleapis.com/v1/places/';
const PLACE_ID_RE = /^[A-Za-z0-9_-]{3,256}$/;
const DEFAULT_REGION_CODES = ['ca'];
const DEFAULT_BC_RECTANGLE = {
    low: { latitude: 48.3, longitude: -139.06 },
    high: { latitude: 60.0, longitude: -114.05 },
};
function resolveRegionCodes() {
    const raw = process.env.GOOGLE_PLACES_REGION_CODES?.trim();
    if (!raw)
        return DEFAULT_REGION_CODES;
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
function resolveBoundsRectangle() {
    const raw = process.env.GOOGLE_PLACES_BOUNDS?.trim();
    if (!raw)
        return DEFAULT_BC_RECTANGLE;
    if (raw.toLowerCase() === 'none' || raw.toLowerCase() === 'all') {
        return undefined;
    }
    const parts = raw.split(',').map((p) => Number(p.trim()));
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
        return DEFAULT_BC_RECTANGLE;
    }
    const [lowLat, lowLng, highLat, highLng] = parts;
    return {
        low: { latitude: lowLat, longitude: lowLng },
        high: { latitude: highLat, longitude: highLng },
    };
}
let PlacesService = class PlacesService {
    requireApiKey() {
        const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
        if (!key) {
            throw new common_1.ServiceUnavailableException('Google Places search is not configured');
        }
        return key;
    }
    throwUpstreamError(status, context) {
        if (status === 404) {
            throw new common_1.NotFoundException('Place not found');
        }
        if (status === 403 || status === 429 || status >= 500) {
            throw new common_1.ServiceUnavailableException(`Google Places ${context} is temporarily unavailable (HTTP ${status})`);
        }
        throw new common_1.BadGatewayException(`Google Places ${context} failed (HTTP ${status})`);
    }
    async autocomplete(query, sessionToken) {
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
                'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat.mainText.text,suggestions.placePrediction.structuredFormat.secondaryText.text',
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
        const data = (await res.json());
        const predictions = [];
        for (const item of data.suggestions ?? []) {
            const pred = item.placePrediction;
            const placeId = pred?.placeId?.trim();
            if (!placeId)
                continue;
            const description = pred?.text?.text?.trim() ?? '';
            const name = pred?.structuredFormat?.mainText?.text?.trim() ||
                description.split(',')[0]?.trim() ||
                trimmed;
            const secondaryText = pred?.structuredFormat?.secondaryText?.text?.trim() ?? '';
            predictions.push({
                placeId,
                name,
                secondaryText,
                description: description || [name, secondaryText].filter(Boolean).join(', '),
            });
        }
        return { predictions };
    }
    async getDetails(placeId, sessionToken) {
        const apiKey = this.requireApiKey();
        const trimmedId = placeId.trim();
        if (!PLACE_ID_RE.test(trimmedId)) {
            throw new common_1.BadRequestException('Invalid placeId');
        }
        const qs = sessionToken?.trim()
            ? `?sessionToken=${encodeURIComponent(sessionToken.trim())}`
            : '';
        const url = `${PLACES_DETAILS_BASE_URL}${encodeURIComponent(trimmedId)}${qs}`;
        const res = await fetch(url, {
            method: 'GET',
            headers: {
                'X-Goog-Api-Key': apiKey,
                'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,websiteUri',
            },
            signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
            this.throwUpstreamError(res.status, 'details');
        }
        const data = (await res.json());
        const lat = data.location?.latitude;
        const lng = data.location?.longitude;
        if (typeof lat !== 'number' ||
            !Number.isFinite(lat) ||
            typeof lng !== 'number' ||
            !Number.isFinite(lng)) {
            throw new common_1.BadGatewayException('Google Places details response is missing coordinates');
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
};
exports.PlacesService = PlacesService;
exports.PlacesService = PlacesService = __decorate([
    (0, common_1.Injectable)()
], PlacesService);
//# sourceMappingURL=places.service.js.map