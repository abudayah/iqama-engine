export declare const MAIL_TRANSPORT: unique symbol;
export interface MailTransport {
    sendMail(options: {
        from: string;
        to: string;
        subject: string;
        text: string;
        html: string;
    }): Promise<unknown>;
}
export interface ApprovalEmailInput {
    to: string;
    displayName?: string | null;
    masjidName: string;
}
export interface VerificationEmailInput {
    to: string;
    displayName?: string | null;
    code: string;
}
export interface SendMailResult {
    sent: boolean;
    skipped?: boolean;
    error?: string;
}
export declare class MailService {
    private readonly injectedTransport?;
    private readonly logger;
    private smtpTransport;
    private warnedUnconfigured;
    constructor(injectedTransport?: MailTransport | undefined);
    private resolveTransport;
    sendApprovalEmail(input: ApprovalEmailInput): Promise<SendMailResult>;
    sendVerificationEmail(input: VerificationEmailInput): Promise<SendMailResult>;
}
