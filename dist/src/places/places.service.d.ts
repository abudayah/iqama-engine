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
export declare class PlacesService {
    private requireApiKey;
    private throwUpstreamError;
    autocomplete(query: string, sessionToken?: string): Promise<{
        predictions: PlacePredictionDto[];
    }>;
    getDetails(placeId: string, sessionToken?: string): Promise<PlaceDetailsDto>;
}
