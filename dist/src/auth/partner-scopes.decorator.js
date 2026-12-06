"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PartnerScopes = exports.PARTNER_SCOPES_KEY = void 0;
const common_1 = require("@nestjs/common");
exports.PARTNER_SCOPES_KEY = 'partner_api_scopes';
const PartnerScopes = (...scopes) => (0, common_1.SetMetadata)(exports.PARTNER_SCOPES_KEY, scopes);
exports.PartnerScopes = PartnerScopes;
//# sourceMappingURL=partner-scopes.decorator.js.map