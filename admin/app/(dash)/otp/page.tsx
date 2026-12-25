import { redirect } from "next/navigation";

/**
 * OTP system & spend dashboard disabled for now.
 * Redirects straight to the main overview.
 */
export default function OtpPage() {
  redirect("/");
}
