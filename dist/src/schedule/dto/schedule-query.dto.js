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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ScheduleQueryDto = void 0;
const class_validator_1 = require("class-validator");
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
class ScheduleQueryDto {
    date;
    start_date;
    end_date;
    masjid;
}
exports.ScheduleQueryDto = ScheduleQueryDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(DATE_REGEX, { message: 'Date values must be in YYYY-MM-DD format' }),
    __metadata("design:type", String)
], ScheduleQueryDto.prototype, "date", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(DATE_REGEX, { message: 'Date values must be in YYYY-MM-DD format' }),
    __metadata("design:type", String)
], ScheduleQueryDto.prototype, "start_date", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(DATE_REGEX, { message: 'Date values must be in YYYY-MM-DD format' }),
    __metadata("design:type", String)
], ScheduleQueryDto.prototype, "end_date", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(SLUG_REGEX, { message: 'masjid must be a valid slug' }),
    __metadata("design:type", String)
], ScheduleQueryDto.prototype, "masjid", void 0);
//# sourceMappingURL=schedule-query.dto.js.map