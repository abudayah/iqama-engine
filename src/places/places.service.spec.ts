import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeOptionalWebsiteUrl } from '../common/website-url';
import { PlacesService } from './places.service';

describe('PlacesService', () => {
  const originalKey = process.env.GOOGLE_PLACES_API_KEY;
  const originalRegions = process.env.GOOGLE_PLACES_REGION_CODES;
  const originalBounds = process.env.GOOGLE_PLACES_BOUNDS;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.GOOGLE_PLACES_API_KEY = 'test-google-places-key';
    delete process.env.GOOGLE_PLACES_REGION_CODES;
    delete process.env.GOOGLE_PLACES_BOUNDS;
  });

  afterEach(() => {
    process.env.GOOGLE_PLACES_API_KEY = originalKey;
    process.env.GOOGLE_PLACES_REGION_CODES = originalRegions;
    process.env.GOOGLE_PLACES_BOUNDS = originalBounds;
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('throws ServiceUnavailableException when GOOGLE_PLACES_API_KEY is unset', async () => {
    delete process.env.GOOGLE_PLACES_API_KEY;
    const service = new PlacesService();

    await expect(service.autocomplete('Masjid')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('calls Google Places autocomplete with field mask and session token', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        suggestions: [
          {
            placePrediction: {
              placeId: 'ChIJ123',
              text: { text: 'Masjid al-Hidayah, 2626 Kingsway Ave' },
              structuredFormat: {
                mainText: { text: 'Masjid al-Hidayah' },
                secondaryText: {
                  text: '2626 Kingsway Ave, Port Coquitlam, BC',
                },
              },
            },
          },
        ],
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const service = new PlacesService();
    const res = await service.autocomplete('Masjid al-Hidayah', 'sess-1');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://places.googleapis.com/v1/places:autocomplete',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'X-Goog-Api-Key': 'test-google-places-key',
          'X-Goog-FieldMask': expect.stringContaining(
            'suggestions.placePrediction.placeId',
          ),
        }),
        body: JSON.stringify({
          input: 'Masjid al-Hidayah',
          sessionToken: 'sess-1',
          includedRegionCodes: ['ca'],
          locationRestriction: {
            rectangle: {
              low: { latitude: 48.3, longitude: -139.06 },
              high: { latitude: 60.0, longitude: -114.05 },
            },
          },
        }),
      }),
    );
    expect(res).toEqual({
      predictions: [
        {
          placeId: 'ChIJ123',
          name: 'Masjid al-Hidayah',
          secondaryText: '2626 Kingsway Ave, Port Coquitlam, BC',
          description: 'Masjid al-Hidayah, 2626 Kingsway Ave',
        },
      ],
    });
  });

  it('fetches place details including websiteUri and rounds coordinates', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'ChIJ123',
        displayName: { text: 'Masjid al-Hidayah' },
        formattedAddress: '2626 Kingsway Ave, Port Coquitlam, BC V3C 1T7',
        location: { latitude: 49.26520471, longitude: -122.77890012 },
        websiteUri: 'https://theisbc.ca',
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const service = new PlacesService();
    const res = await service.getDetails('ChIJ123', 'sess-1');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://places.googleapis.com/v1/places/ChIJ123?sessionToken=sess-1',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          'X-Goog-Api-Key': 'test-google-places-key',
          'X-Goog-FieldMask':
            'id,displayName,formattedAddress,location,websiteUri',
        }),
      }),
    );
    expect(res).toEqual({
      placeId: 'ChIJ123',
      name: 'Masjid al-Hidayah',
      address: '2626 Kingsway Ave, Port Coquitlam, BC V3C 1T7',
      latitude: 49.265205,
      longitude: -122.7789,
      websiteUrl: 'https://theisbc.ca',
    });
  });

  it('maps Google 429/403 responses to ServiceUnavailableException', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
    }) as unknown as typeof fetch;

    const service = new PlacesService();
    await expect(service.autocomplete('Masjid')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('omits region and bounds when GOOGLE_PLACES_REGION_CODES and GOOGLE_PLACES_BOUNDS are none', async () => {
    process.env.GOOGLE_PLACES_REGION_CODES = 'none';
    process.env.GOOGLE_PLACES_BOUNDS = 'none';

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ suggestions: [] }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const service = new PlacesService();
    await service.autocomplete('Masjid', 'sess-2');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://places.googleapis.com/v1/places:autocomplete',
      expect.objectContaining({
        body: JSON.stringify({
          input: 'Masjid',
          sessionToken: 'sess-2',
        }),
      }),
    );
  });
});

describe('normalizeOptionalWebsiteUrl', () => {
  it('handles undefined, null, empty, bare domains, and valid URLs', () => {
    expect(normalizeOptionalWebsiteUrl(undefined)).toBeUndefined();
    expect(normalizeOptionalWebsiteUrl(null)).toBeNull();
    expect(normalizeOptionalWebsiteUrl('   ')).toBeNull();
    expect(normalizeOptionalWebsiteUrl('theisbc.ca')).toBe(
      'https://theisbc.ca/',
    );
    expect(normalizeOptionalWebsiteUrl('https://masjid.org/about')).toBe(
      'https://masjid.org/about',
    );
  });

  it('rejects invalid schemes and malformed hosts', () => {
    expect(() => normalizeOptionalWebsiteUrl('javascript:alert(1)')).toThrow(
      BadRequestException,
    );
    expect(() => normalizeOptionalWebsiteUrl('not-a-domain')).toThrow(
      BadRequestException,
    );
  });
});
