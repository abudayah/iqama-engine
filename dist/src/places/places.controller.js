"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlacesController = void 0;
const common_1 = require("@nestjs/common");
const throttler_1 = require("@nestjs/throttler");
const class_validator_1 = require("class-validator");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const places_service_1 = require("./places.service");
class PlacesAutocompleteDto {
    query;
    sessionToken;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(3),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], PlacesAutocompleteDto.prototype, "query", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(128),
    __metadata("design:type", String)
], PlacesAutocompleteDto.prototype, "sessionToken", void 0);
let PlacesController = class PlacesController {
    places;
    constructor(places) {
        this.places = places;
    }
    assertVerifiedSession(req) {
        const principal = req.principal;
        if (principal?.role === 'PENDING_USER' &&
            principal.emailVerified === false) {
            throw new common_1.ForbiddenException('Please verify your email address before continuing');
        }
    }
    autocomplete(dto, req) {
        this.assertVerifiedSession(req);
        return this.places.autocomplete(dto.query, dto.sessionToken);
    }
    getDetails(placeId, sessionToken, req) {
        this.assertVerifiedSession(req);
        return this.places.getDetails(placeId, sessionToken);
    }
};
exports.PlacesController = PlacesController;
__decorate([
    (0, common_1.Post)('autocomplete'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, throttler_1.Throttle)({ admin: { limit: 30, ttl: 60_000 } }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [PlacesAutocompleteDto, Object]),
    __metadata("design:returntype", void 0)
], PlacesController.prototype, "autocomplete", null);
__decorate([
    (0, common_1.Get)(':placeId'),
    (0, throttler_1.Throttle)({ admin: { limit: 20, ttl: 60_000 } }),
    __param(0, (0, common_1.Param)('placeId')),
    __param(1, (0, common_1.Query)('sessionToken')),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], PlacesController.prototype, "getDetails", null);
exports.PlacesController = PlacesController = __decorate([
    (0, common_1.Controller)('api/v1/places'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard),
    __metadata("design:paramtypes", [places_service_1.PlacesService])
], PlacesController);
//# sourceMappingURL=places.controller.js.map