"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isDstActive = isDstActive;
const dayjs_1 = __importDefault(require("../dayjs"));
function isDstActive(date, tz) {
    const d = dayjs_1.default.tz(`${date}T12:00:00`, tz);
    const y = date.slice(0, 4);
    const stdOffset = Math.min(dayjs_1.default.tz(`${y}-01-01T12:00:00`, tz).utcOffset(), dayjs_1.default.tz(`${y}-07-01T12:00:00`, tz).utcOffset());
    return d.utcOffset() > stdOffset;
}
//# sourceMappingURL=is-dst.js.map