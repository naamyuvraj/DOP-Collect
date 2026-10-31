import { redirect } from "next/navigation";

/**
 * OTP system & MSG91 dashboard disabled for now.
 * Redirects straight to the main overview.
 */
export default function OtpPage() {
  redirect("/");
}
