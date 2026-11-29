
import { useState } from "react";
import { LockKeyhole, ArrowRight, ArrowLeft, CheckCircle2 } from "lucide-react";
import { apiFetch } from "./api";
import "./ResetPasswordPage.css";

export default function ResetPasswordPage({ theme, onBackToLogin }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const params = new URLSearchParams(window.location.search);
  const uid = params.get("uid");
  const token = params.get("token");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!uid || !token) {
      setError("This password reset link is invalid.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }

    setLoading(true);

    try {
      const response = await apiFetch("accounts/reset-password/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          uid,
          token,
          new_password: password,
          confirm_password: confirmPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorMessage = Array.isArray(data.error)
          ? data.error.join(" ")
          : data.error || "Password reset failed.";

        setError(errorMessage);
        return;
      }

      setSuccess(true);
      setMessage(data.message || "Your password has been reset successfully.");
    } catch {
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`auth-page ${theme === "light" ? "auth-light" : ""}`}>
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo">S</div>
          <span>SocialFlow</span>
        </div>

        <div className="auth-heading">
          <h1>{success ? "Password updated!" : "Create a new password"}</h1>
          <p>
            {success
              ? "Your SocialFlow account is ready to use with your new password."
              : "Choose a strong password to secure your account."}
          </p>
        </div>

        {success ? (
          <div className="reset-success-content">
            <CheckCircle2 size={42} />
            <div className="auth-success">{message}</div>

            <button
              type="button"
              className="auth-submit"
              onClick={onBackToLogin}
            >
              Back to Login
              <ArrowRight size={18} />
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            <label>New password</label>
            <div className="auth-input">
              <LockKeyhole size={18} />
              <input
                type="password"
                placeholder="Enter your new password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>

            <label>Confirm new password</label>
            <div className="auth-input">
              <LockKeyhole size={18} />
              <input
                type="password"
                placeholder="Confirm your new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>

            {error && <div className="auth-error">{error}</div>}

            <button
              type="submit"
              className="auth-submit"
              disabled={loading}
            >
              {loading ? "Resetting..." : "Reset Password"}
              {!loading && <ArrowRight size={18} />}
            </button>

            <button
              type="button"
              className="auth-back-button"
              onClick={onBackToLogin}
            >
              <ArrowLeft size={16} />
              Back to Login
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
