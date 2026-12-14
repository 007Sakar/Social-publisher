
import { useEffect, useState } from "react";
import {
  User,
  Palette,
  Bell,
  Shield,
  Save,
  Moon,
  Sun,
  Monitor,
  Mail,
  Lock,
  CheckCircle2,
  Youtube,
  Instagram,
} from "lucide-react";

import { apiFetch } from "./api";
import YourData from "./YourData";
import "./SettingsPage.css";

function SettingsPage({
  appearance,
  setAppearance,
  onUserUpdated,
  instagramNotice,
}) {
  const [activeTab, setActiveTab] = useState("profile");

  // PASSWORD STATUS
  const [hasPassword, setHasPassword] = useState(null);
  const [passwordStatusLoading, setPasswordStatusLoading] = useState(true);

  // PROFILE
  const [profile, setProfile] = useState({
    name: "SocialFlow User",
    username: "",
    email: "",
    bio: "",
  });

  // NOTIFICATIONS
  const [notifications, setNotifications] = useState({
    scheduled: true,
    published: true,
    failed: true,
    reminders: true,
  });

  // GENERAL STATE
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // PASSWORD CHANGE STATE
  const [passwordData, setPasswordData] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });

  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

// YOUTUBE ACCOUNT STATE
const [youtubeAccounts, setYoutubeAccounts] = useState([]);
const [youtubeLoading, setYoutubeLoading] = useState(true);
const [youtubeConnecting, setYoutubeConnecting] = useState(false);
const [youtubeDisconnecting, setYoutubeDisconnecting] = useState(null);
// INSTAGRAM ACCOUNT STATE
const [instagramAccounts, setInstagramAccounts] = useState([]);
const [instagramLoading, setInstagramLoading] = useState(true);
const [instagramConnecting, setInstagramConnecting] = useState(false);
const [instagramDisconnecting, setInstagramDisconnecting] = useState(null);


  // LOAD PASSWORD STATUS
  useEffect(() => {
    let active = true;

    const loadPasswordStatus = async () => {
      try {
        const response = await apiFetch("accounts/profile/");

        if (!response.ok) {
          throw new Error("Could not check password status.");
        }

        const data = await response.json();

        if (active) {
          setHasPassword(data.has_password);
        }
      } catch (error) {
        if (active) {
          console.error("Password status error:", error);
          setNotice(error.message);
        }
      } finally {
        if (active) {
          setPasswordStatusLoading(false);
        }
      }
    };

    loadPasswordStatus();

    return () => {
      active = false;
    };
  }, []);

  // LOAD SETTINGS FROM DJANGO
  useEffect(() => {
    let active = true;

    const loadSettings = async () => {
      try {
        setLoading(true);

        const response = await apiFetch("settings/");

        if (!response.ok) {
          throw new Error("Could not load your settings.");
        }

        const data = await response.json();

        if (!active) return;

        setProfile({
          name: data.display_name || "SocialFlow User",
          username: data.username || "",
          email: data.email || "",
          bio: data.bio || "",
        });

        setNotifications({
          scheduled: true,
          published: true,
          failed: true,
          reminders: true,
          ...(data.notifications || {}),
        });

        if (data.appearance) {
          setAppearance(data.appearance);
        }
      } catch (error) {
        if (active) {
          setNotice(error.message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadSettings();

    return () => {
      active = false;
    };
  }, [setAppearance]);

// LOAD CONNECTED YOUTUBE ACCOUNTS
useEffect(() => {
  let active = true;

  const loadYouTubeAccounts = async () => {
    try {
      const response = await apiFetch("youtube/status/");

      if (!response.ok) {
        throw new Error("Could not load connected YouTube accounts.");
      }

      const data = await response.json();

      if (active) {
        setYoutubeAccounts(data);
      }
    } catch (error) {
      if (active) {
        console.error("YouTube account error:", error);
      }
    } finally {
      if (active) {
        setYoutubeLoading(false);
      }
    }
  };

  loadYouTubeAccounts();

  return () => {
    active = false;
  };
}, []);


// LOAD CONNECTED INSTAGRAM ACCOUNTS
useEffect(() => {
  let active = true;

  const loadInstagramAccounts = async () => {
    try {
      const response = await apiFetch("instagram/status/");

      if (!response.ok) {
        throw new Error("Could not load connected Instagram accounts.");
      }

      const data = await response.json();

      if (active) {
        setInstagramAccounts(data);
      }
    } catch (error) {
      if (active) {
        console.error("Instagram account error:", error);
      }
    } finally {
      if (active) {
        setInstagramLoading(false);
      }
    }
  };

  loadInstagramAccounts();

  return () => {
    active = false;
  };
}, []);


  // SETTINGS TABS
  const tabs = [
    { id: "profile", label: "Profile", icon: User },
    { id: "appearance", label: "Appearance", icon: Palette },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "account", label: "Account", icon: Shield },
  ];

  // UPDATE PROFILE
  const updateProfile = (field, value) => {
    setProfile((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  // TOGGLE NOTIFICATIONS
  const toggleNotification = (field) => {
    setNotifications((previous) => ({
      ...previous,
      [field]: !previous[field],
    }));
  };

  // SAVE SETTINGS TO DJANGO
  const handleSave = async () => {
    try {
      setSaving(true);
      setNotice("");

      const response = await apiFetch("settings/", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: profile.username,
          display_name: profile.name,
          bio: profile.bio,
          notifications,
          appearance,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail ||
          Object.values(data).flat().join(" ") ||
          "Could not save your settings."
        );
      }

      if (onUserUpdated) {
        onUserUpdated({
          username: data.username,
          display_name: data.display_name,
        });
      }

      setNotice("Settings saved successfully!");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSaving(false);
    }
  };

  // SET OR CHANGE PASSWORD
  const handleChangePassword = async (e) => {
    e.preventDefault();

    try {
      setChangingPassword(true);
      setNotice("");

      const response = await apiFetch("accounts/change-password/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(passwordData),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorMessage = Object.values(data)
          .flat()
          .join(" ");

        throw new Error(
          errorMessage || "Could not save your password."
        );
      }

      setPasswordData({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });

      setHasPassword(true);

      setNotice(
        hasPassword
          ? "Password changed successfully!"
          : "Password set successfully!"
      );
    } catch (error) {
      setNotice(error.message);
    } finally {
      setChangingPassword(false);
    }
  };




  // CONNECT YOUTUBE ACCOUNT
  const handleConnectYouTube = async () => {
    try {
      setYoutubeConnecting(true);
      setNotice("");

      const response = await apiFetch("youtube/connect/", {
        method: "POST",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not start YouTube connection."
        );
      }

      if (!data.authorization_url) {
        throw new Error("Google authorization URL was not returned.");
      }

      window.location.href = data.authorization_url;
    } catch (error) {
      setNotice(error.message);
      setYoutubeConnecting(false);
    }
  };



    // CONNECT INSTAGRAM ACCOUNT
  const handleConnectInstagram = async () => {
    try {
      setInstagramConnecting(true);
      setNotice("");

      const response = await apiFetch("instagram/connect/", {
        method: "POST",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not start Instagram connection."
        );
      }

      if (!data.authorization_url) {
        throw new Error("Instagram authorization URL was not returned.");
      }

      window.location.href = data.authorization_url;
    } catch (error) {
      setNotice(error.message);
      setInstagramConnecting(false);
    }
  };

  // DISCONNECT YOUTUBE ACCOUNT
  const handleDisconnectYouTube = async (accountId) => {
    const confirmed = window.confirm(
      "Are you sure you want to disconnect this YouTube account?"
    );

    if (!confirmed) return;

    try {
      setYoutubeDisconnecting(accountId);
      setNotice("");

      const response = await apiFetch("youtube/disconnect/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          account_id: accountId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || data.error || "Could not disconnect YouTube account."
        );
      }

      setYoutubeAccounts((previous) =>
        previous.filter((account) => account.id !== accountId)
      );

      setNotice("YouTube account disconnected successfully!");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setYoutubeDisconnecting(null);
    }
  };




  // LOADING SCREEN
  if (loading) {
    return (
      <section className="settings-page">
        <div className="settings-panel">
          <p>Loading your account settings...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="settings-page">
      <div className="settings-heading">
        <div>
          <h2>Settings</h2>
          <p>Manage your SocialFlow preferences and account.</p>
        </div>
      </div>

      {notice && (
        <div className="settings-notice">
          <CheckCircle2 size={18} />
          {notice}
        </div>
      )}

      <div className="settings-layout">

        {/* SIDEBAR */}
        <aside className="settings-sidebar">
          {tabs.map((tab) => {
            const Icon = tab.icon;

            return (
              <button
                key={tab.id}
                className={activeTab === tab.id ? "active" : ""}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={18} />
                {tab.label}
              </button>
            );
          })}
        </aside>

        <div className="settings-content">

          {/* PROFILE */}
          {activeTab === "profile" && (
            <div className="settings-panel">
              <div className="settings-panel-heading">
                <h3>Profile Information</h3>
                <p>Manage your personal profile details.</p>
              </div>

              <div className="settings-avatar-section">
                <div className="settings-avatar">
                  {profile.name.charAt(0).toUpperCase() || "S"}
                </div>

                <div>
                  <h4>{profile.name}</h4>
                  <p>Your SocialFlow profile</p>
                </div>
              </div>

              <div className="settings-form">
                <label>
                  Display Name
                  <input
                    value={profile.name}
                    onChange={(e) =>
                      updateProfile("name", e.target.value)
                    }
                    placeholder="Your name"
                  />
                </label>

                <label>
                  Username
                  <input
                    value={profile.username}
                    onChange={(e) =>
                      updateProfile("username", e.target.value)
                    }
                    placeholder="Choose a username"
                    required
                  />
                </label>

                <label>
                  Email Address
                  <input
                    type="email"
                    value={profile.email}
                    readOnly
                  />
                </label>

                <label>
                  Bio
                  <textarea
                    value={profile.bio}
                    onChange={(e) =>
                      updateProfile("bio", e.target.value)
                    }
                    placeholder="Tell us about yourself..."
                    rows={4}
                  />
                </label>
              </div>

              <button
                className="primary-button settings-save-button"
                onClick={handleSave}
                disabled={saving}
              >
                <Save size={16} />
                {saving ? "Saving..." : "Save Profile"}
              </button>
            </div>
          )}

          {/* APPEARANCE */}
          {activeTab === "appearance" && (
            <div className="settings-panel">
              <div className="settings-panel-heading">
                <h3>Appearance</h3>
                <p>Choose how SocialFlow looks on your device.</p>
              </div>

              <div className="settings-options">
                {[
                  {
                    id: "dark",
                    name: "Dark Mode",
                    description: "A dark interface for comfortable viewing.",
                    icon: Moon,
                  },
                  {
                    id: "light",
                    name: "Light Mode",
                    description: "A bright interface with light backgrounds.",
                    icon: Sun,
                  },
                  {
                    id: "system",
                    name: "System Default",
                    description: "Follow your device appearance settings.",
                    icon: Monitor,
                  },
                ].map((option) => {
                  const Icon = option.icon;

                  return (
                    <button
                      key={option.id}
                      className={`settings-option ${
                        appearance === option.id ? "selected" : ""
                      }`}
                      onClick={() => setAppearance(option.id)}
                    >
                      <Icon size={22} />

                      <div>
                        <strong>{option.name}</strong>
                        <p>{option.description}</p>
                      </div>

                      <span className="settings-radio">
                        {appearance === option.id ? "●" : "○"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                className="primary-button settings-save-button"
                onClick={handleSave}
                disabled={saving}
              >
                <Save size={16} />
                {saving ? "Saving..." : "Save Appearance"}
              </button>
            </div>
          )}

          {/* NOTIFICATIONS */}
          {activeTab === "notifications" && (
            <div className="settings-panel">
              <div className="settings-panel-heading">
                <h3>Notification Preferences</h3>
                <p>Choose which notifications you want to receive.</p>
              </div>

              <div className="settings-notification-list">
                {[
                  {
                    id: "scheduled",
                    title: "Scheduled Posts",
                    description: "Get notified about upcoming scheduled posts.",
                  },
                  {
                    id: "published",
                    title: "Published Posts",
                    description: "Get notified when posts are published.",
                  },
                  {
                    id: "failed",
                    title: "Failed Posts",
                    description: "Get notified when a post fails.",
                  },
                  {
                    id: "reminders",
                    title: "Reminders",
                    description: "Receive reminders about your content schedule.",
                  },
                ].map((item) => (
                  <div
                    className="settings-notification-item"
                    key={item.id}
                  >
                    <div>
                      <strong>{item.title}</strong>
                      <p>{item.description}</p>
                    </div>

                    <button
                      className={`settings-toggle ${
                        notifications[item.id] ? "enabled" : ""
                      }`}
                      onClick={() => toggleNotification(item.id)}
                      aria-label={`Toggle ${item.title}`}
                    >
                      <span />
                    </button>
                  </div>
                ))}
              </div>

              <button
                className="primary-button settings-save-button"
                onClick={handleSave}
                disabled={saving}
              >
                <Save size={16} />
                {saving ? "Saving..." : "Save Notifications"}
              </button>
            </div>
          )}

          {/* ACCOUNT */}
          {activeTab === "account" && (
            <div className="settings-panel">
              <div className="settings-panel-heading">
                <h3>Account Management</h3>
                <p>Manage your account security and access.</p>
              </div>

              <YourData />

              <div className="settings-account-item">
                <div className="settings-account-icon">
                  <Mail size={20} />
                </div>

                <div>
                  <strong>Email Address</strong>
                  <p>{profile.email}</p>
                </div>
              </div>

              <div className="settings-account-item">
                <div className="settings-account-icon">
                  <Lock size={20} />
                </div>

                <div>
                  <strong>Password & Security</strong>
                  <p>
                    {hasPassword
                      ? "Update your SocialFlow password."
                      : "Create a password for username and password login."}
                  </p>
                </div>
              </div>

              {passwordStatusLoading ? (
                <p>Checking your password settings...</p>
              ) : hasPassword === null ? (
                <p>
                  Could not verify your password status. Please reload
                  the page and try again.
                </p>
              ) : (
                <form
                  className="settings-form password-form"
                  onSubmit={handleChangePassword}
                >
                  {/* CURRENT PASSWORD: ONLY FOR EXISTING PASSWORD USERS */}
                  {hasPassword && (
                    <label>
                      Current Password

                      <input
                        type={showPasswords ? "text" : "password"}
                        value={passwordData.current_password}
                        onChange={(e) =>
                          setPasswordData({
                            ...passwordData,
                            current_password: e.target.value,
                          })
                        }
                        placeholder="Enter current password"
                        required
                      />
                    </label>
                  )}

                  <label>
                    New Password

                    <input
                      type={showPasswords ? "text" : "password"}
                      value={passwordData.new_password}
                      onChange={(e) =>
                        setPasswordData({
                          ...passwordData,
                          new_password: e.target.value,
                        })
                      }
                      placeholder="Enter new password"
                      minLength={8}
                      required
                    />
                  </label>

                  <label>
                    Confirm New Password

                    <input
                      type={showPasswords ? "text" : "password"}
                      value={passwordData.confirm_password}
                      onChange={(e) =>
                        setPasswordData({
                          ...passwordData,
                          confirm_password: e.target.value,
                        })
                      }
                      placeholder="Confirm new password"
                      minLength={8}
                      required
                    />
                  </label>

                  <label className="password-visibility">
                    <input
                      type="checkbox"
                      checked={showPasswords}
                      onChange={(e) =>
                        setShowPasswords(e.target.checked)
                      }
                    />
                    Show passwords
                  </label>

                  <button
                    type="submit"
                    className="primary-button settings-save-button"
                    disabled={changingPassword}
                  >
                    <Lock size={16} />

                    {changingPassword
                      ? "Saving..."
                      : hasPassword
                        ? "Change Password"
                        : "Set Password"}
                  </button>
                </form>
              )}


{/* YOUTUBE ACCOUNT CONNECTION */}
<div className="youtube-connection-section">
  <div className="settings-panel-heading">
    <h3>Social Media Connections</h3>
    <p>Connect your YouTube channel to publish videos through SocialFlow.</p>
  </div>

  <div className="settings-account-item">
    <div className="settings-account-icon youtube-icon">
      <Youtube size={20} />
    </div>

    <div className="youtube-account-info">
      <strong>YouTube</strong>
      <p>Connect and manage your YouTube channel.</p>
    </div>
  </div>

  {youtubeLoading ? (
    <p className="youtube-empty-message">
      Loading YouTube connections...
    </p>
  ) : youtubeAccounts.length === 0 ? (
    <p className="youtube-empty-message">
      No YouTube accounts connected yet.
    </p>
  ) : (
    <div className="youtube-account-list">
      {youtubeAccounts.map((account) => (
        <div className="youtube-connected-account" key={account.id}>
          <div className="youtube-connected-details">
            <strong>{account.channel_title}</strong>
            <span>Channel ID: {account.channel_id}</span>
            <span className="youtube-connected-status">Connected</span>
          </div>

          <button
            type="button"
            className="youtube-disconnect-button"
            onClick={() => handleDisconnectYouTube(account.id)}
            disabled={youtubeDisconnecting === account.id}
          >
            {youtubeDisconnecting === account.id
              ? "Disconnecting..."
              : "Disconnect"}
          </button>
        </div>
      ))}
    </div>
  )}

  <button
    type="button"
    className="primary-button youtube-connect-button"
    onClick={handleConnectYouTube}
    disabled={youtubeConnecting}
  >
    <Youtube size={17} />
    {youtubeConnecting ? "Connecting..." : "Connect YouTube Account"}
  </button>
</div>

{/* INSTAGRAM ACCOUNT CONNECTION */}
<div className="youtube-connection-section">
  {instagramNotice && (
  <div className="notice">
    <CheckCircle2 size={17} />
    <span>{instagramNotice}</span>
  </div>
)}
  <div className="settings-panel-heading">
    <h3>Instagram</h3>
    <p>Connect your professional Instagram account to publish through SocialFlow.</p>
  </div>

  <div className="settings-account-item">
    <div className="settings-account-icon">
      <Instagram size={20} />
    </div>

    <div className="youtube-account-info">
      <strong>Instagram</strong>
      <p>Connect and manage your Instagram account.</p>
    </div>
  </div>



  {instagramLoading ? (
  <p className="youtube-empty-message">
    Loading Instagram connections...
  </p>
) : instagramAccounts.length === 0 ? (
  <p className="youtube-empty-message">
    No Instagram accounts connected yet.
  </p>
) : (
  <div className="youtube-account-list">
    {instagramAccounts.map((account) => (
      <div className="youtube-connected-account" key={account.id}>
        <div className="youtube-connected-details">
          <strong>@{account.username}</strong>
          <span>Instagram ID: {account.instagram_user_id}</span>
          <span className="youtube-connected-status">Connected</span>
        </div>
      </div>
    ))}
  </div>
)}

  <button
    type="button"
    className="primary-button youtube-connect-button"
    onClick={handleConnectInstagram}
    disabled={instagramConnecting}
  >
    <Instagram size={17} />
    {instagramConnecting
      ? "Connecting..."
      : "Connect Instagram Account"}
  </button>
</div>


              <div className="settings-account-warning">
                <Shield size={20} />

                <div>
                  <strong>Account Security</strong>
                  <p>
                    Your account is protected by SocialFlow authentication.
                  </p>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </section>
  );
}

export default SettingsPage;
