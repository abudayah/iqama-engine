import type { AuthenticatedRequest } from '../auth/auth.types';
import { PlacesService } from './places.service';
declare class PlacesAutocompleteDto {
    query: string;
    sessionToken?: string;
}
export declare class PlacesController {
    private readonly places;
    constructor(places: PlacesService);
    private assertVerifiedSession;
    autocomplete(dto: PlacesAutocompleteDto, req: AuthenticatedRequest): Promise<{
        predictions: import("./places.service").PlacePredictionDto[];
    }>;
    getDetails(placeId: string, sessionToken: string | undefined, req: AuthenticatedRequest): Promise<import("./places.service").PlaceDetailsDto>;
}
export {};
