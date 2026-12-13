"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlatformModule = void 0;
const common_1 = require("@nestjs/common");
const prisma_module_1 = require("../prisma/prisma.module");
const auth_module_1 = require("../auth/auth.module");
const platform_controller_1 = require("./platform.controller");
const platform_users_controller_1 = require("./platform-users.controller");
const platform_service_1 = require("./platform.service");
const partner_admin_controller_1 = require("./partner-admin.controller");
const partner_read_controller_1 = require("./partner-read.controller");
const schedule_builder_module_1 = require("../schedule-builder/schedule-builder.module");
const override_module_1 = require("../override/override.module");
const iqama_rules_module_1 = require("../iqama-rules/iqama-rules.module");
const hijri_calendar_module_1 = require("../hijri-calendar/hijri-calendar.module");
const adhan_config_module_1 = require("../adhan-config/adhan-config.module");
const masjid_logo_controller_1 = require("./masjid-logo.controller");
const masjid_logo_service_1 = require("../storage/masjid-logo.service");
const partner_credentials_controller_1 = require("./partner-credentials.controller");
const partner_staff_controller_1 = require("./partner-staff.controller");
const platform_access_requests_controller_1 = require("./platform-access-requests.controller");
const notifications_controller_1 = require("./notifications.controller");
const notifications_service_1 = require("./notifications.service");
const mail_module_1 = require("../mail/mail.module");
let PlatformModule = class PlatformModule {
};
exports.PlatformModule = PlatformModule;
exports.PlatformModule = PlatformModule = __decorate([
    (0, common_1.Module)({
        imports: [
            prisma_module_1.PrismaModule,
            auth_module_1.AuthModule,
            mail_module_1.MailModule,
            schedule_builder_module_1.ScheduleBuilderModule,
            override_module_1.OverrideModule,
            iqama_rules_module_1.IqamaRulesModule,
            hijri_calendar_module_1.HijriCalendarModule,
            adhan_config_module_1.AdhanConfigModule,
        ],
        controllers: [
            platform_controller_1.PlatformController,
            platform_users_controller_1.PlatformUsersController,
            partner_admin_controller_1.PartnerAdminController,
            partner_read_controller_1.PartnerReadController,
            masjid_logo_controller_1.MasjidLogoController,
            partner_credentials_controller_1.PartnerCredentialsController,
            partner_staff_controller_1.PartnerStaffController,
            platform_access_requests_controller_1.PlatformAccessRequestsController,
            notifications_controller_1.NotificationsController,
            notifications_controller_1.MasjidOnboardingRequestsController,
            notifications_controller_1.PlatformMasjidOnboardingRequestsController,
        ],
        providers: [platform_service_1.PlatformService, masjid_logo_service_1.MasjidLogoService, notifications_service_1.NotificationsService],
        exports: [platform_service_1.PlatformService, masjid_logo_service_1.MasjidLogoService, notifications_service_1.NotificationsService],
    })
], PlatformModule);
//# sourceMappingURL=platform.module.js.map