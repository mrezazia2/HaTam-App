export function otpMessage(error: string, stage: "request" | "verify", retryAfter?: number, attemptsLeft?: number) {
  switch (error) {
    case "ACCOUNT_NOT_FOUND": return "برای این شماره حسابی وجود ندارد. ابتدا ثبت‌نام کنید و کد جدید بگیرید.";
    case "ROLE_MISMATCH": return "این شماره با نقش دیگری ثبت شده است. نوع حساب را تغییر دهید و کد جدید بگیرید.";
    case "ACCOUNT_NOT_ACTIVE": return "حساب شما فعال نیست. با پشتیبانی تماس بگیرید.";
    case "OTP_EXPIRED": return "زمان استفاده از کد تمام شده است. کد جدید بگیرید.";
    case "OTP_LOCKED":
    case "OTP_EXPIRED_OR_LOCKED": return "این کد دیگر قابل استفاده نیست. کد جدید بگیرید.";
    case "OTP_INVALID": return attemptsLeft === 0 ? "تعداد تلاش‌های مجاز تمام شد. کد جدید بگیرید." : "کد واردشده صحیح نیست. دوباره بررسی کنید.";
    case "RATE_LIMITED": return retryAfter ? "درخواست‌ها زیاد بوده است. " + Math.ceil(retryAfter / 60).toLocaleString("fa-IR") + " دقیقه دیگر تلاش کنید." : "کمی بعد دوباره تلاش کنید.";
    case "INVALID_REQUEST": return stage === "request" ? "شماره موبایل و نوع حساب را بررسی کنید." : "شماره و کد چهاررقمی را بررسی کنید.";
    case "SMS_NOT_CONFIGURED": return "سرویس پیامک فعال نیست. با پشتیبانی تماس بگیرید.";
    case "UNTRUSTED_ORIGIN": return "صفحه را از نشانی رسمی حاتم باز کنید.";
    default: return stage === "request" ? "ارسال پیامک انجام نشد. کمی بعد دوباره تلاش کنید." : "تأیید کد انجام نشد. اتصال اینترنت را بررسی و دوباره تلاش کنید.";
  }
}
