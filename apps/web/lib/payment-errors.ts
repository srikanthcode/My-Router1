export interface RazorpayFailureError {
  code?: string;
  reason?: string;
  source?: string;
  step?: string;
  description?: string;
}

/**
 * Turns Razorpay's structured failure object into guidance the payer can act on.
 * Everything here comes from the `payment.failed` event or Fetch Payment API:
 * error.code / reason / source / step / description.
 */
export function describeRazorpayFailure(error?: RazorpayFailureError | null): string {
  const reason = error?.reason || "";
  const source = error?.source || "";
  const fallback = error?.description || "Payment failed. Please try another method.";

  switch (reason) {
    case "payment_risk_check_failed":
      if (source === "issuer_bank" || source === "beneficiary_bank") {
        return "Your bank or UPI app blocked this payment on a risk check. Retrying the same bank/UPI will fail again — choose a different bank account, UPI app, Card, or NetBanking.";
      }
      return "Razorpay's internal risk filter blocked this attempt (common when paying your own merchant UPI/phone or repeating rapid ₹1 tests). Try a different payer UPI/phone, Card, or NetBanking.";
    case "card_not_enrolled":
      return "3D Secure (OTP) is not enabled on this card by your bank. Enable online transactions in your bank app or pay with UPI / another card.";
    case "incorrect_card_details":
      return "Incorrect card number, expiry, or CVV. Re-check card details or use UPI / NetBanking.";
    case "international_transaction_not_allowed":
      return "International transactions are disabled on this card. Pay in INR via UPI/RuPay/NetBanking or enable international usage on your card.";
    case "payment_timed_out":
      return "UPI approval timed out before confirmation. Please open your UPI app promptly or retry inside Checkout.";
    case "transaction_on_vpa_restricted":
      return "This UPI ID is blocked by your bank or UPI provider. Use a different UPI account.";
    case "insufficient_funds":
      return "Insufficient balance in the selected account. Try another account or payment method.";
    case "incorrect_pin":
      return "Incorrect UPI PIN. You can retry with the correct PIN.";
    case "debit_instrument_blocked":
      return "This account or card is blocked for online payments. Try a different account.";
    case "bank_account_invalid":
      return "The bank account linked to this UPI ID is invalid. Try another account.";
    case "payment_cancelled":
    case "payment_declined":
    case "customer_cancelled":
      return "The payment was cancelled or declined. You can retry or choose another method.";
    case "bank_technical_error":
    case "gateway_technical_error":
    case "issuer_technical_error":
    case "upi_app_technical_error":
      return "A temporary bank or UPI error occurred. Any debited amount is refunded automatically; please retry in a few minutes.";
    case "payment_method_not_enabled":
    case "merchant_not_activated":
      return "This payment method is not enabled for the merchant. Please use another method.";
    default:
      return fallback;
  }
}
