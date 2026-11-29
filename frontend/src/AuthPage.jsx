
import { useState } from "react";
import { apiFetch } from "./api";
import {
  LockKeyhole,
  Mail,
  User,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import "./AuthPage.css";
import { GoogleLogin } from "@react-oauth/google";

export default function AuthPage({ onLogin, theme }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const isRegister = mode === "register";
  const isForgot = mode === "forgot";

  function changeMode(newMode) {
    setMode(newMode);
    setError("");
    setMessage("");
  }

  async function handleGoogleSuccess(credentialResponse) {
    setError("");
    setLoading(true);

    try {
      const response = await apiFetch("accounts/google/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          credential: credentialResponse.credential,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Google login failed.");
        return;
      }

      onLogin(data);
    } catch {
      setError("Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const response = await apiFetch("accounts/forgot-password/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Unable to process your request.");
        return;
      }

      setMessage(
        data.message ||
          "If an account with that email exists, a password reset link has been sent."
      );
    } catch {
      setError("Unable to connect to the server. Make sure Django is running.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (isRegister && password !== password2) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const endpoint = isRegister
        ? "accounts/register/"
        : "accounts/login/";

      const body = isRegister
        ? { username, email, password, password2 }
        : { username, password };

      const response = await apiFetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok) {
        const messages = Object.values(data)
          .flat()
          .map((item) =>
            typeof item === "string" ? item : JSON.stringify(item)
          );

        setError(messages.join(" ") || "Something went wrong.");
        return;
      }

      onLogin(data);
    } catch {
      setError("Unable to connect to the server. Make sure Django is running.");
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
          <h1>
            {isForgot
              ? "Forgot your password?"
              : isRegister
                ? "Create your account"
                : "Welcome back"}
          </h1>

          <p>
            {isForgot
              ? "Enter your email address and we'll send you a password reset link."
              : isRegister
                ? "Start managing your social media in one place."
                : "Sign in to continue to your SocialFlow dashboard."}
          </p>
        </div>

        {!isForgot && (
          <div className="auth-tabs">
            <button
              type="button"
              className={!isRegister ? "active" : ""}
              onClick={() => changeMode("login")}
            >
              Login
            </button>

            <button
              type="button"
              className={isRegister ? "active" : ""}
              onClick={() => changeMode("register")}
            >
              Register
            </button>
          </div>
        )}

        {isForgot ? (
          <form onSubmit={handleForgotPassword} className="auth-form">
            <label>Email address</label>

            <div className="auth-input">
              <Mail size={18} />
              <input
                type="email"
                placeholder="Enter your registered email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            {error && <div className="auth-error">{error}</div>}

            {message && (
              <div className="auth-success">
                {message}
              </div>
            )}

            <button
              type="submit"
              className="auth-submit"
              disabled={loading}
            >
              {loading ? "Sending..." : "Send Reset Link"}
              {!loading && <ArrowRight size={18} />}
            </button>

            <button
              type="button"
              className="auth-back-button"
              onClick={() => changeMode("login")}
            >
              <ArrowLeft size={16} />
              Back to Login
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            <label>Username</label>

            <div className="auth-input">
              <User size={18} />
              <input
                type="text"
                placeholder="Enter your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="username"
              />
            </div>

            {isRegister && (
              <>
                <label>Email address</label>
                <div className="auth-input">
                  <Mail size={18} />
                  <input
                    type="email"
                    placeholder="Enter your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                  />
                </div>
              </>
            )}

            <label>Password</label>

            <div className="auth-input">
              <LockKeyhole size={18} />
              <input
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete={isRegister ? "new-password" : "current-password"}
              />
            </div>

            {!isRegister && (
              <div className="auth-forgot-row">
                <button
                  type="button"
                  onClick={() => changeMode("forgot")}
                >
                  Forgot password?
                </button>
              </div>
            )}

            {isRegister && (
              <>
                <label>Confirm password</label>
                <div className="auth-input">
                  <LockKeyhole size={18} />
                  <input
                    type="password"
                    placeholder="Confirm your password"
                    value={password2}
                    onChange={(e) => setPassword2(e.target.value)}
                    required
                    autoComplete="new-password"
                  />
                </div>
              </>
            )}

            {error && <div className="auth-error">{error}</div>}

            <div className="google-login-section">
              <div className="auth-divider">
                <span>OR CONTINUE WITH</span>
              </div>

              <div className="google-login-button">
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={() => setError("Google login was unsuccessful.")}
                  useOneTap={false}
                  theme="outline"
                  size="large"
                  shape="rectangular"
                  text="continue_with"
                  width="100%"
                />
              </div>
            </div>

            <button
              type="submit"
              className="auth-submit"
              disabled={loading}
            >
              {loading
                ? "Please wait..."
                : isRegister
                  ? "Create Account"
                  : "Sign In"}

              {!loading && <ArrowRight size={18} />}
            </button>
          </form>
        )}

        {!isForgot && (
          <p className="auth-footer">
            {isRegister
              ? "Already have an account?"
              : "Don't have an account?"}

            <button
              type="button"
              onClick={() => changeMode(isRegister ? "login" : "register")}
            >
              {isRegister ? "Sign in" : "Create account"}
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
