"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = exports.ObserveInstrument = exports.ObserveModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const cache_manager_1 = require("@nestjs/cache-manager");
const app_config_1 = require("./config/app.config");
const schedule_module_1 = require("./schedule/schedule.module");
const auth_module_1 = require("./auth/auth.module");
const platform_module_1 = require("./platform/platform.module");
const onboarding_module_1 = require("./onboarding/onboarding.module");
const admin_module_1 = require("./admin/admin.module");
const health_module_1 = require("./health/health.module");
const hijri_calendar_module_1 = require("./hijri-calendar/hijri-calendar.module");
const adhan_config_module_1 = require("./adhan-config/adhan-config.module");
const core_1 = require("@nestjs/core");
const throttler_1 = require("@nestjs/throttler");
const throttle_config_1 = require("./throttle/throttle.config");
const iqama_rules_module_1 = require("./iqama-rules/iqama-rules.module");
const mcp_module_1 = require("./mcp/mcp.module");
const places_module_1 = require("./places/places.module");
const path_1 = require("path");
const observe_1 = require("@nestjs/observe");
({ ObserveModule: exports.ObserveModule, ObserveInstrument: exports.ObserveInstrument } = (0, observe_1.createObserveModule)());
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({
                isGlobal: true,
                envFilePath: (0, path_1.join)(__dirname, '..', '..', '.env'),
                load: [app_config_1.appConfig],
            }),
            cache_manager_1.CacheModule.register({
                isGlobal: true,
                ttl: 10 * 60 * 1000,
                max: 5000,
            }),
            throttler_1.ThrottlerModule.forRoot(throttle_config_1.THROTTLER_OPTIONS),
            auth_module_1.AuthModule,
            platform_module_1.PlatformModule,
            onboarding_module_1.OnboardingModule,
            schedule_module_1.ScheduleModule,
            admin_module_1.AdminModule,
            health_module_1.HealthModule,
            hijri_calendar_module_1.HijriCalendarModule,
            adhan_config_module_1.AdhanConfigModule,
            iqama_rules_module_1.IqamaRulesModule,
            mcp_module_1.McpModule,
            places_module_1.PlacesModule,
            exports.ObserveModule.forRoot({
                appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
                appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
                serviceId: 'iqama-engine',
            }),
        ],
        controllers: [],
        providers: [{ provide: core_1.APP_GUARD, useClass: throttler_1.ThrottlerGuard }],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map