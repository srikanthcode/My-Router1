export interface RazorpayFailureError {
  code?: string;
  reason?: string;
  source?: string;
  step?: string;
  description?: string;
}

export type PaymentErrorKind =
  | "provider_decline"
  | "bank_decline"
  | "international_unsupported"
  | "timeout"
  | "retryable_cancel"
  | "card_details"
  | "technical_error"
  | "unknown";

export interface ClassifiedPaymentError {
  kind: PaymentErrorKind;
  title: string;
  message: string;
  retryableInPopup: boolean;
}

/**
 * Classifies Razorpay's structured failure object into a clear category
 * (provider/bank decline vs timeout vs retryable cancel) and user-actionable guidance.
 */
export function classifyRazorpayFailure(error?: RazorpayFailureError | null): ClassifiedPaymentError {
  const reason = (error?.reason || "").toLowerCase();
  const source = (error?.source || "").toLowerCase();
  const description = error?.description || "";
  const fallbackMessage = description || "Payment failed. Please try another method.";

  switch (reason) {
    case "payment_risk_check_failed":
      if (source === "issuer_bank" || source === "beneficiary_bank") {
        return {
          kind: "bank_decline",
          title: "Bank / UPI risk decline",
          message:
            "Your bank or UPI app blocked this payment on a risk check. Retrying the same bank/UPI will usually fail — choose a different bank account, UPI app, Card, or NetBanking.",
          retryableInPopup: true,
        };
      }
      return {
        kind: "provider_decline",
        title: "Provider risk decline",
        message:
          "Razorpay's internal risk filter blocked this attempt (common when paying your own merchant UPI/phone or repeating rapid ₹1 tests). Try a different payer UPI/phone, Card, or NetBanking.",
        retryableInPopup: true,
      };
    case "international_transaction_not_allowed":
      if (source === "business" || /not supported|not activated/i.test(description)) {
        return {
          kind: "international_unsupported",
          title: "USD / International cards pending activation",
          message:
            "USD / International cards are pending activation on this merchant account. Switch to INR and pay via UPI, domestic Card, or NetBanking.",
          retryableInPopup: false,
        };
      }
      return {
        kind: "international_unsupported",
        title: "International card declined",
        message:
          "International transactions are disabled on this card. Switch to INR via UPI/RuPay/NetBanking or enable international usage on your card.",
        retryableInPopup: true,
      };
    case "payment_method_not_enabled":
    case "merchant_not_activated":
      return {
        kind: "international_unsupported",
        title: "Method or currency pending activation",
        message:
          "This payment method or currency is not currently enabled for the merchant. Please switch to INR and pay via UPI, domestic Card, or NetBanking.",
        retryableInPopup: true,
      };
    case "card_not_enrolled":
      return {
        kind: "bank_decline",
        title: "3D Secure / OTP not enabled",
        message:
          "3D Secure (OTP) is not enabled on this card by your bank. Enable online transactions in your bank app or pay with UPI / another card.",
        retryableInPopup: true,
      };
    case "incorrect_card_details":
      return {
        kind: "card_details",
        title: "Incorrect card details",
        message: "Incorrect card number, expiry, or CVV. Re-check card details or use UPI / NetBanking.",
        retryableInPopup: true,
      };
    case "payment_timed_out":
      return {
        kind: "timeout",
        title: "Bank / UPI approval timed out",
        message:
          "UPI or bank approval timed out before confirmation. Open your UPI app promptly or retry inside Checkout — if money was debited, click Check payment status.",
        retryableInPopup: true,
      };
    case "transaction_on_vpa_restricted":
      return {
        kind: "bank_decline",
        title: "UPI ID restricted by bank",
        message: "This UPI ID is blocked by your bank or UPI provider. Use a different UPI account.",
        retryableInPopup: true,
      };
    case "insufficient_funds":
      return {
        kind: "bank_decline",
        title: "Insufficient funds",
        message: "Insufficient balance in the selected account. Try another account or payment method.",
        retryableInPopup: true,
      };
    case "incorrect_pin":
      return {
        kind: "card_details",
        title: "Incorrect UPI PIN",
        message: "Incorrect UPI PIN. You can retry with the correct PIN.",
        retryableInPopup: true,
      };
    case "debit_instrument_blocked":
      return {
        kind: "bank_decline",
        title: "Card or account blocked",
        message: "This account or card is blocked for online payments. Try a different account.",
        retryableInPopup: true,
      };
    case "bank_account_invalid":
      return {
        kind: "bank_decline",
        title: "Invalid linked bank account",
        message: "The bank account linked to this UPI ID is invalid. Try another account.",
        retryableInPopup: true,
      };
    case "payment_declined":
    case "authentication_failed":
      return {
        kind: "bank_decline",
        title: "Bank / issuer decline",
        message: "The payment was declined by your bank or card issuer during verification. Retry with another card, UPI app, or NetBanking.",
        retryableInPopup: true,
      };
    case "payment_cancelled":
    case "customer_cancelled":
      return {
        kind: "retryable_cancel",
        title: "Checkout cancelled (retryable)",
        message: "The payment was cancelled before completion. No charge was confirmed — you can safely retry or choose another method.",
        retryableInPopup: true,
      };
    case "bank_technical_error":
    case "gateway_technical_error":
    case "issuer_technical_error":
    case "upi_app_technical_error":
      return {
        kind: "technical_error",
        title: "Temporary bank / gateway error",
        message:
          "A temporary bank or UPI error occurred. Any debited amount is refunded automatically; please retry in a few minutes or check status below.",
        retryableInPopup: true,
      };
    default:
      return {
        kind: "unknown",
        title: source ? `Payment failed (${source.replace(/_/g, " ")})` : "Payment attempt failed",
        message: fallbackMessage,
        retryableInPopup: true,
      };
  }
}

/**
 * Classifies backend checkout/verify API errors into the same banner shape so
 * currency capability blocks, timeouts, and declines render consistently.
 */
export function classifyCheckoutApiError(message: string, code?: string): ClassifiedPaymentError {
  const lower = `${code || ""} ${message}`.toLowerCase();
  if (
    lower.includes("usd_checkout") ||
    lower.includes("international") ||
    lower.includes("pending activation") ||
    lower.includes("not enabled for the merchant")
  ) {
    return {
      kind: "international_unsupported",
      title: "USD / International cards pending activation",
      message,
      retryableInPopup: false,
    };
  }
  if (lower.includes("timeout") || lower.includes("timed out")) {
    return {
      kind: "timeout",
      title: "Verification / gateway timeout",
      message,
      retryableInPopup: true,
    };
  }
  if (lower.includes("risk")) {
    return {
      kind: "provider_decline",
      title: "Provider risk decline",
      message,
      retryableInPopup: true,
    };
  }
  if (lower.includes("cancel")) {
    return {
      kind: "retryable_cancel",
      title: "Checkout cancelled (retryable)",
      message,
      retryableInPopup: true,
    };
  }
  return {
    kind: "unknown",
    title: "Checkout error",
    message,
    retryableInPopup: true,
  };
}

/**
 * Turns Razorpay's structured failure object into guidance the payer can act on.
 * Everything here comes from the `payment.failed` event or Fetch Payment API:
 * error.code / reason / source / step / description.
 */
export function describeRazorpayFailure(error?: RazorpayFailureError | null): string {
  return classifyRazorpayFailure(error).message;
}
