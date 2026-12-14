
import { useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,CalendarDays, Send, Image,Video, Settings, Plus, Users, Music2,LogOut,
   UploadCloud, PlayCircle,Camera, Clock3, CheckCircle2,AlertCircle,X,FileVideo2,
   Sparkles, BarChart3, Link2, Hash, Eye, MoreHorizontal, Search,Bell,ChevronDown,  Instagram,
} from "lucide-react";

import "./App.css";
import CalendarPage from "./CalendarPage";
import ComposerCheck from "./ComposerCheck";
import PublishedPage from "./PublishedPage";
import DraftsPage from "./DraftsPage";
import AnalyticsPage from "./AnalyticsPage";
import SettingsPage from "./SettingsPage";
import AuthPage from "./AuthPage";
import ResetPasswordPage from "./ResetPasswordPage";
import { apiFetch } from "./api";


const API_URL = "http://127.0.0.1:8000/api/";

const platforms = [
  {
    id: "youtube",
    name: "YouTube",
    icon: PlayCircle,
    color: "#ff4545"
  },
  {
    id: "instagram",
    name: "Instagram",
    icon: Camera,
    color: "#e85b9b"
  },
  {
    id: "facebook",
    name: "Facebook",
    icon: Users,
    color: "#4388ed"
  },
  {
    id: "tiktok",
    name: "TikTok",
    icon: Music2,
    color: "#eeeeee"
  }
];

const navigation = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Create Post", icon: Plus },
  { name: "Scheduled", icon: CalendarDays },
  { name: "Drafts", icon: FileVideo2 },
  { name: "Published", icon: Send },
  { name: "Media Library", icon: Image },
  { name: "Analytics", icon: BarChart3 },
  { name: "Settings", icon: Settings }
];

function App() {
  const [activePage, setActivePage] = useState(() =>
  new URLSearchParams(window.location.search).get("instagram") === "connected"
    ? "Settings"
    : "Overview"
);

const [authToken, setAuthToken] = useState(() =>
  sessionStorage.getItem("socialflow_token")
);

const [currentUser, setCurrentUser] = useState(null);

const [authChecking, setAuthChecking] = useState(() =>
  Boolean(sessionStorage.getItem("socialflow_token"))
);
  
  const [theme, setTheme] = useState("dark");

  const [postStats, setPostStats] = useState({
    total: 0,
    scheduled: 0,
    published: 0,
  });


  const [selectedPlatforms, setSelectedPlatforms] = useState([]);


  // YOUTUBE PUBLISHING STATE
  const [youtubeAccounts, setYoutubeAccounts] = useState([]);
  const [selectedYoutubeAccountId, setSelectedYoutubeAccountId] = useState("");
  const [youtubeTitle, setYoutubeTitle] = useState("");
  const [youtubeDescription, setYoutubeDescription] = useState("");
  const [youtubePrivacy, setYoutubePrivacy] = useState("private");
  const [youtubeUploading, setYoutubeUploading] = useState(false);
  
  // INSTAGRAM PUBLISHING STATE
const [instagramAccounts, setInstagramAccounts] = useState([]);
const [selectedInstagramAccountId, setSelectedInstagramAccountId] = useState("");
const [instagramPublishing, setInstagramPublishing] = useState(false);



// LOAD CONNECTED INSTAGRAM ACCOUNTS
useEffect(() => {
  if (!authToken) {
    setInstagramAccounts([]);
    setSelectedInstagramAccountId("");
    return;
  }

  const loadInstagramAccounts = async () => {
    try {
      const response = await apiFetch("instagram/status/");

      if (!response.ok) {
        throw new Error("Could not load Instagram accounts.");
      }

      const data = await response.json();

      setInstagramAccounts(data);

      if (data.length > 0) {
        setSelectedInstagramAccountId((previous) =>
          previous || String(data[0].id)
        );
      } else {
        setSelectedInstagramAccountId("");
      }
    } catch (error) {
      console.error("Instagram accounts loading error:", error);
    }
  };

  loadInstagramAccounts();
}, [authToken]);



  const [file, setFile] = useState(null);
  const [mediaItems, setMediaItems] = useState([]);
  const [uploadedMedia, setUploadedMedia] = useState(null);
  const [selectedCarouselMedia, setSelectedCarouselMedia] = useState([]);
  const [showMediaPreview, setShowMediaPreview] = useState(false);
  const [previewCarouselIndex, setPreviewCarouselIndex] = useState(0);
  const [selectingMedia, setSelectingMedia] = useState(false); 
  const [selectingCarouselMedia, setSelectingCarouselMedia] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingPost, setSavingPost] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [caption, setCaption] = useState("");
  const [editingDraftId, setEditingDraftId] = useState(null);

  const [publishingMode, setPublishingMode] = useState("now");

  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");

  const [notice, setNotice] = useState("");
  const [instagramNotice, setInstagramNotice] = useState("");

  useEffect(() => {
    if (!sessionStorage.getItem("socialflow_token")) return;
    const refresh = async () => {
      for (const [url, save] of [
        ["youtube/status/", setYoutubeAccounts],
        ["instagram/status/", setInstagramAccounts],
      ]) {
        try {
          const res = await apiFetch(url);
          if (res.ok) save(await res.json());
        } catch {
          // keep the last known status
        }
      }
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [activePage]);

useEffect(() => {
  const params = new URLSearchParams(window.location.search);

  if (params.get("instagram") === "connected") {
    setInstagramNotice("Instagram account connected successfully!");

    window.history.replaceState({}, "", window.location.pathname);
  }
}, []);

  const [previewUrl, setPreviewUrl] = useState("");

  const [dragging, setDragging] = useState(false);

  const fileInputRef = useRef(null);


  // HANDLE SUCCESSFUL LOGIN OR REGISTRATION
const handleLogin = (data) => {
  sessionStorage.setItem("socialflow_token", data.token);

  setCurrentUser({
    id: data.id,
    username: data.username,
    email: data.email,
  });

  setAuthToken(data.token);
};

// HANDLE LOGOUT
const handleLogout = async () => {
  try {
    await apiFetch("accounts/logout/", {
      method: "POST",
    });
  } catch (error) {
    console.error("Logout error:", error);
  } finally {
    sessionStorage.removeItem("socialflow_token");

    setAuthToken(null);
    setCurrentUser(null);
    setMediaItems([]);
    setPostStats({
      total: 0,
      scheduled: 0,
      published: 0,
    });

    setActivePage("Overview");
  }
};

// VERIFY EXISTING LOGIN SESSION
useEffect(() => {
  if (!authToken) {
    setAuthChecking(false);
    return;
  }

  let active = true;

  const verifySession = async () => {
    try {
      const response = await apiFetch("accounts/profile/");

      if (!response.ok) {
        throw new Error("Session expired.");
      }

      const data = await response.json();

      if (active) {
        setCurrentUser(data);
      }
    } catch (error) {
      console.error("Authentication error:", error);

      sessionStorage.removeItem("socialflow_token");

      if (active) {
        setAuthToken(null);
        setCurrentUser(null);
      }
    } finally {
      if (active) {
        setAuthChecking(false);
      }
    }
  };

  verifySession();

  return () => {
    active = false;
  };
}, [authToken]);


// LOAD ACCOUNT-SPECIFIC APPEARANCE
useEffect(() => {
  if (!authToken) {
    setTheme("dark");
    return;
  }

  let active = true;

  const loadAppearance = async () => {
    try {
      const response = await apiFetch("settings/");

      if (!response.ok) {
        throw new Error("Could not load appearance settings.");
      }

      const data = await response.json();

      if (active) {
        setTheme(data.appearance || "dark");
      }
    } catch (error) {
      console.error("Appearance loading error:", error);
    }
  };

  loadAppearance();

  return () => {
    active = false;
  };
}, [authToken]);


  // LOAD MEDIA FROM DJANGO BACKEND
  useEffect(() => {
    if (!authToken) return;
    const loadMedia = async () => {
      try {
       const response = await apiFetch("");

        if (!response.ok) {
          throw new Error("Could not load media.");
        }

        const data = await response.json();

        setMediaItems(data);
      } catch (error) {
        console.error("Media loading error:", error);
      }
    };

    loadMedia();
  }, [authToken]);


// LOAD CONNECTED YOUTUBE ACCOUNTS
useEffect(() => {
  if (!authToken) {
    setYoutubeAccounts([]);
    setSelectedYoutubeAccountId("");
    return;
  }

  const loadYoutubeAccounts = async () => {
    try {
      const response = await apiFetch("youtube/status/");

      if (!response.ok) {
        throw new Error("Could not load YouTube accounts.");
      }

      const data = await response.json();

      setYoutubeAccounts(data);

      if (data.length > 0) {
        setSelectedYoutubeAccountId((previous) =>
          previous || String(data[0].id)
        );
      } else {
        setSelectedYoutubeAccountId("");
      }

    } catch (error) {
      console.error("YouTube accounts loading error:", error);
    }
  };

  loadYoutubeAccounts();
}, [authToken]);




  // LOAD POST STATISTICS FROM DJANGO BACKEND
useEffect(() => {
  if (!authToken) return;

  const loadPostStats = async () => {
    try {
      const response = await apiFetch("scheduled/");

      if (!response.ok) {
        throw new Error("Could not load post statistics.");
      }

      const data = await response.json();

      const posts = Array.isArray(data)
        ? data
        : data.results || [];

      setPostStats({
        total: posts.length,
        scheduled: posts.filter(
          (post) => post.status === "scheduled"
        ).length,
        published: posts.filter(
          (post) => post.status === "published"
        ).length,
      });

    } catch (error) {
      console.error("Post statistics error:", error);
    }
  };

  loadPostStats();
}, [activePage, authToken]);


  // CREATE LOCAL FILE PREVIEW
  useEffect(() => {
    if (!file) {
      setPreviewUrl("");
      return;
    }

    const url = URL.createObjectURL(file);

    setPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [file]);

  // SELECT OR DESELECT PLATFORMS
  const togglePlatform = (id) => {
    setSelectedPlatforms((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  };

  // UPLOAD FILE TO DJANGO BACKEND
  const handleFile = async (selectedFile) => {
    if (!selectedFile) return;

    console.log("Upload function triggered:", selectedFile.name);

    // Validate file type
    if (
      !selectedFile.type.startsWith("video/") &&
      !selectedFile.type.startsWith("image/")
    ) {
      setNotice("Please select a valid image or video file.");
      return;
    }

    // Validate file size (500 MB maximum)
    if (selectedFile.size > 500 * 1024 * 1024) {
      setNotice("File size cannot exceed 500 MB.");
      return;
    }

    // Display local preview immediately
    setFile(selectedFile);

    setUploadedMedia(null);

    setUploading(true);

    setNotice("Uploading your media...");

    try {
      const formData = new FormData();

      formData.append("title", selectedFile.name);

      formData.append("file", selectedFile);

      const response = await apiFetch("", {
        method: "POST",
        body: formData
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));

        throw new Error(
          errorData.file?.[0] ||
          errorData.title?.[0] ||
          errorData.detail ||
          "Upload failed."
        );
      }

      const uploaded = await response.json();

      console.log("Upload successful:", uploaded);

      setUploadedMedia(uploaded);

      // Update media library
      setMediaItems((previous) => [
        uploaded,
        ...previous.filter((item) => item.id !== uploaded.id)
      ]);

      setNotice("Media uploaded successfully!");

    } catch (error) {
      console.error("Upload error:", error);

      setNotice(error.message || "Upload failed.");

    } finally {
      setUploading(false);
    }
  };

  // HANDLE DRAG AND DROP
  const handleDrop = (event) => {
    event.preventDefault();

    setDragging(false);

    handleFile(event.dataTransfer.files[0]);
  };


// PUBLISH VIDEO TO YOUTUBE
const handleYouTubePublish = async () => {
  if (!uploadedMedia || uploadedMedia.media_type !== "video") {
    setNotice("Please upload a video before publishing to YouTube.");
    return;
  }

  if (!selectedYoutubeAccountId) {
    setNotice("Please select a connected YouTube channel.");
    return;
  }

  if (!youtubeTitle.trim()) {
    setNotice("Please enter a YouTube video title.");
    return;
  }

  try {
    setYoutubeUploading(true);
    setNotice("Uploading video to YouTube. Please wait...");

    const response = await apiFetch("youtube/upload/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        account_id: selectedYoutubeAccountId,
        media_id: uploadedMedia.id,
        title: youtubeTitle.trim(),
        description: youtubeDescription,
        privacy_status: youtubePrivacy,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "YouTube upload failed.");
    }

    setNotice(
      `Video published successfully! YouTube link: ${data.video_url}`
    );

    setPostStats((previous) => ({
      ...previous,
      total: previous.total + 1,
      published: previous.published + 1,
    }));

  } catch (error) {
    console.error("YouTube publishing error:", error);
    setNotice(error.message || "YouTube publishing failed.");
  } finally {
    setYoutubeUploading(false);
  }
};

// PUBLISH IMAGE TO INSTAGRAM
const handleInstagramPublish = async () => {
  if (!uploadedMedia || uploadedMedia.media_type !== "image") {
    setNotice("Please upload or select an image to publish on Instagram.");
    return;
  }

  if (!selectedInstagramAccountId) {
    setNotice("Please connect and select an Instagram account first.");
    return;
  }

  try {
    setInstagramPublishing(true);
    setNotice("Publishing image to Instagram. Please wait...");

    const response = await apiFetch("instagram/publish-image/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        account_id: selectedInstagramAccountId,
        media_id: uploadedMedia.id,
        caption: caption,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || data.message || "Instagram publishing failed."
      );
    }

    setNotice(
      `Image published successfully to Instagram @${data.username}!`
    );

    setPostStats((previous) => ({
      ...previous,
      total: previous.total + 1,
      published: previous.published + 1,
    }));

  } catch (error) {
    console.error("Instagram publishing error:", error);
    setNotice(error.message || "Could not publish to Instagram.");
  } finally {
    setInstagramPublishing(false);
  }
};






// PUBLISH REEL TO INSTAGRAM
const handleInstagramReelPublish = async () => {
  if (!uploadedMedia || uploadedMedia.media_type !== "video") {
    setNotice("Please upload or select a video to publish as an Instagram Reel.");
    return;
  }

  if (!selectedInstagramAccountId) {
    setNotice("Please connect and select an Instagram account first.");
    return;
  }

  try {
    setInstagramPublishing(true);
    setNotice("Publishing Reel to Instagram. Video processing may take several minutes...");

    const response = await apiFetch("instagram/publish-reel/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        account_id: selectedInstagramAccountId,
        media_id: uploadedMedia.id,
        caption: caption,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || data.message || "Instagram Reel publishing failed."
      );
    }

    setNotice(
      `Reel published successfully to Instagram @${data.username}!`
    );

    setPostStats((previous) => ({
      ...previous,
      total: previous.total + 1,
      published: previous.published + 1,
    }));

  } catch (error) {
    console.error("Instagram Reel publishing error:", error);
    setNotice(error.message || "Could not publish Reel to Instagram.");
  } finally {
    setInstagramPublishing(false);
  }
};


// PUBLISH CAROUSEL TO INSTAGRAM
const handleInstagramCarouselPublish = async () => {
  if (
    selectedCarouselMedia.length < 2 ||
    selectedCarouselMedia.length > 10
  ) {
    setNotice("Please select between 2 and 10 images for your carousel.");
    return;
  }

  if (!selectedInstagramAccountId) {
    setNotice("Please connect and select an Instagram account first.");
    return;
  }

  if (!caption.trim()) {
    setNotice("Please write a caption for your carousel.");
    return;
  }

  try {
    setInstagramPublishing(true);
    setNotice("Publishing your Instagram carousel. Please wait...");

    const response = await apiFetch("instagram/publish-carousel/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        account_id: selectedInstagramAccountId,
        media_ids: selectedCarouselMedia.map((item) => item.id),
        caption: caption.trim(),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || data.message || "Instagram carousel publishing failed."
      );
    }

    setNotice(
      `Carousel published successfully to Instagram @${data.username}!`
    );

    setPostStats((previous) => ({
      ...previous,
      total: previous.total + 1,
      published: previous.published + 1,
    }));

  } catch (error) {
    console.error("Instagram carousel publishing error:", error);
    setNotice(error.message || "Could not publish carousel to Instagram.");
  } finally {
    setInstagramPublishing(false);
  }
};






  // PREPARE POST
const handleSubmit = async () => {
  if (!uploadedMedia) {
    setNotice("Please upload your media successfully first.");
    return;
  }

  if (selectedPlatforms.length === 0) {
    setNotice("Please select at least one platform.");
    return;
  }

  if (!caption.trim()) {
    setNotice("Please write a caption.");
    return;
  }





  

  let scheduledAt = null;

  if (publishingMode === "schedule") {
    if (!scheduledDate || !scheduledTime) {
      setNotice("Please select a scheduled date and time.");
      return;
    }

    scheduledAt = new Date(
      `${scheduledDate}T${scheduledTime}`
    );

    if (isNaN(scheduledAt.getTime()) || scheduledAt <= new Date()) {
      setNotice("Please select a future date and time.");
      return;
    }
  }

  const postStatus =
    publishingMode === "schedule" ? "scheduled" : "draft";

  const postData = {
    caption: caption.trim(),
    media: uploadedMedia.id,
    platforms: selectedPlatforms,
    scheduled_at: scheduledAt ? scheduledAt.toISOString() : null,
    status: postStatus,
  };

  try {
    setSavingPost(true);
    setNotice("");

    const response = await apiFetch("scheduled/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(postData),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail ||
        JSON.stringify(data) ||
        "Could not save your post."
      );
    }

    setPostStats((previous) => ({
      ...previous,
      total: previous.total + 1,
      scheduled:
        previous.scheduled + (postStatus === "scheduled" ? 1 : 0),
    }));

    clearComposer();

    setNotice(
      postStatus === "scheduled"
        ? "Your post has been scheduled successfully!"
        : "Your post has been saved as a draft!"
    );

  } catch (error) {
    console.error("Post saving error:", error);
    setNotice(error.message || "Something went wrong while saving.");
  } finally {
    setSavingPost(false);
  }
};

  // DELETE MEDIA FROM DJANGO BACKEND
  const handleDeleteMedia = async (mediaId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this media file?"
    );

    if (!confirmed) return;

    setDeletingId(mediaId);

    try {
      const response = await apiFetch(`${mediaId}/`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Could not delete this media file.");
      }

      setMediaItems((previous) =>
        previous.filter((item) => item.id !== mediaId)
      );

      if (uploadedMedia?.id === mediaId) {
        setUploadedMedia(null);
        setFile(null);
      }

      setNotice("Media deleted successfully!");
    } catch (error) {
      console.error("Delete error:", error);
      setNotice(error.message || "Delete failed.");
    } finally {
      setDeletingId(null);
    }
  };

  // CLEAR COMPOSER
  const clearComposer = () => {
  setFile(null);

  setUploadedMedia(null);
  setSelectedCarouselMedia([]);
  setSelectingCarouselMedia(false);
  setSelectingMedia(false);

  setCaption("");

    setCaption("");

    setSelectedPlatforms([]);
    setSelectedYoutubeAccountId(
  youtubeAccounts.length > 0
    ? String(youtubeAccounts[0].id)
    : ""
);

    setYoutubeTitle("");
    setYoutubeDescription("");
    setYoutubePrivacy("private");     

    setScheduledDate("");

    setScheduledTime("");

    setPublishingMode("now");

    setNotice("Composer cleared.");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const isVideo =
  file
    ? file.type.startsWith("video/")
    : uploadedMedia?.media_type === "video";

  
  // DETECT PASSWORD RESET URL
const isResetPasswordPage =
  window.location.pathname.replace(/\/+$/, "") === "/reset-password";

if (isResetPasswordPage) {
  return (
    <ResetPasswordPage
      theme={theme}
      onBackToLogin={() => {
        window.history.replaceState({}, "", "/");
        window.location.reload();
      }}
    />
  );
}

// VERIFYING LOGIN
if (authChecking) {
  return (
    <div className="auth-page">
      <p>Verifying your account...</p>
    </div>
  );
}

// SHOW LOGIN PAGE
if (!authToken) {
  return (
    <AuthPage
      onLogin={handleLogin}
      theme={theme}
    />
  );
}
  return (
    <div
  className="app-shell"
  data-theme={
    theme === "system"
      ? (window.matchMedia("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark")
      : theme
  }
>

      {/* SIDEBAR */}
      <aside className="sidebar">

        <div className="brand">
          <div className="brand-icon">
            <Send size={21} />
          </div>

          <div>
            <h2>SocialFlow</h2>
            <span>Publishing Studio</span>
          </div>
        </div>

        <div className="workspace">
          <div className="workspace-avatar">S</div>

          <div className="workspace-info">
            <strong>My Workspace</strong>
            <span>Personal account</span>
          </div>

          <ChevronDown size={16} />
        </div>

        <div className="nav-label">WORKSPACE</div>

        <nav className="navigation">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.name}
                className={`nav-item ${
                  activePage === item.name ? "active" : ""
                }`}
                onClick={() => {
                  setActivePage(item.name);
                  setNotice("");
                }}
              >
                <Icon size={19} />

                <span>{item.name}</span>

                {item.name === "Scheduled" && (
  <span className="nav-count">{postStats.scheduled}</span>
)}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">

          <div className="upgrade-card">
            <Sparkles size={19} />

            <strong>SocialFlow Pro</strong>

            <p>Your personal publishing workspace.</p>

            <span className="local-badge">
              LOCAL DEVELOPMENT
            </span>
          </div>

    <div className="profile">
  <div className="profile-avatar">
   {(currentUser?.display_name || currentUser?.username || "U")
  .charAt(0)
  .toUpperCase()}
  </div>

  <div className="profile-info">
    <strong>
  {currentUser?.display_name || currentUser?.username || "User"}
</strong>
    <span>{currentUser?.email || "Account"}</span>
  </div>

  <button
    className="logout-button"
    onClick={handleLogout}
    title="Log out"
  >
    <LogOut size={20} />
    <span>Logout</span>
  </button>
</div>

        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main-content">

        {/* TOP BAR */}
        <header className="topbar">

          <div className="breadcrumb">
            <span>Workspace</span>
            <span>/</span>
            <strong>{activePage}</strong>
          </div>

          <div className="top-actions">

            <button className="icon-button">
              <Search size={19} />
            </button>

            <button className="icon-button notification">
              <Bell size={19} />
              <i />
            </button>

            <div className="top-avatar">S</div>

          </div>

        </header>

        <div className="page-container">

          {/* WELCOME SECTION */}
          <div className="welcome-row">

            <div>
              <div className="eyebrow">
                YOUR SOCIAL MEDIA COMMAND CENTER
              </div>

              <h1>
  {activePage === "Overview"
   ? `Good to see you, ${
    currentUser?.display_name || currentUser?.username || "there"
  }!`
    : activePage}
</h1>

              <p>
                {activePage === "Overview"
                  ? "Manage your content and publishing from one place."
                  : "Your centralized social media management workspace."}
              </p>
            </div>

            <button
              className="primary-button"
              onClick={() => setActivePage("Create Post")}
            >
              <Plus size={18} />
              Create post
            </button>

          </div>

          {/* STATISTICS */}
          <div className="stats-grid">

            <div className="stat-card">
              <div className="stat-top">
                <span>Total posts</span>

                <div className="stat-icon purple">
                  <Send size={19} />
                </div>
              </div>

              <h2>{postStats.total}</h2>

<span className="stat-description">
  Total posts in your workspace
</span>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Scheduled posts</span>

                <div className="stat-icon blue">
                  <Clock3 size={19} />
                </div>
              </div>

              <h2>{postStats.scheduled}</h2>

<span className="stat-description">
  Upcoming content
</span>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Published</span>

                <div className="stat-icon green">
                  <CheckCircle2 size={19} />
                </div>
              </div>

             <h2>{postStats.published}</h2>

<span className="stat-description">
  Successfully published
</span>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Connected accounts</span>

                <div className="stat-icon orange">
                  <Link2 size={19} />
                </div>
              </div>

              <h2>
                0<span className="stat-total"> / 4</span>
              </h2>

              <span className="stat-description">
                Accounts connected
              </span>
            </div>

          </div>

       {activePage === "Scheduled" ? (
  <CalendarPage mediaItems={mediaItems} />
) : activePage === "Drafts" ? (
  <DraftsPage />
) : activePage === "Published" ? (
  <PublishedPage />
) : activePage === "Analytics" ? (
  <AnalyticsPage />
) : activePage === "Settings" ? (



<SettingsPage
  appearance={theme}
  setAppearance={setTheme}
  instagramNotice={instagramNotice}
  onUserUpdated={(updatedUser) => {
    setCurrentUser((previous) => ({
      ...previous,
      ...updatedUser,
    }));
  }}
/>
) : activePage === "Media Library" ? (
            <section style={{ marginTop: "30px" }}>


           
<div className="section-heading">
  <div>
    <h2>Your media library</h2>
    <p>All images and videos uploaded to your workspace.</p>
  </div>

  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
    {selectingCarouselMedia && (
      <button
        className="primary-button"
        onClick={() => {
          if (selectedCarouselMedia.length < 2) {
            setNotice("Please select at least 2 images for your carousel.");
            return;
          }

          setSelectingCarouselMedia(false);
          setActivePage("Create Post");
          setUploadedMedia(null);
          setFile(null);
          setNotice(`${selectedCarouselMedia.length} images selected for your carousel.`);
        }}
      >
        <CheckCircle2 size={17} />
        Done Selecting ({selectedCarouselMedia.length})
      </button>
    )}

    <button
      className="primary-button"
      onClick={() => {
        setSelectingMedia(false);
        setSelectingCarouselMedia(false);
        setActivePage("Create Post");
      }}
    >
      <Plus size={18} />
      Upload media
    </button>
  </div>
</div>


              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                  gap: "15px",
                  margin: "25px 0",
                }}
              >
                <div className="stat-card">
                  <span>Total media files</span>
                  <h2>{mediaItems.length}</h2>
                </div>

                <div className="stat-card">
                  <span>Images</span>
                  <h2>
                    {mediaItems.filter((item) => item.media_type === "image").length}
                  </h2>
                </div>

                <div className="stat-card">
                  <span>Videos</span>
                  <h2>
                    {mediaItems.filter((item) => item.media_type === "video").length}
                  </h2>
                </div>
              </div>

              {notice && (
                <div className="notice" style={{ marginBottom: "18px" }}>
                  <AlertCircle size={17} />
                  <span>{notice}</span>
                </div>
              )}

              {mediaItems.length === 0 ? (
                <div
                  className="composer-card"
                  style={{ textAlign: "center", padding: "55px 20px" }}
                >
                  <Image size={42} />
                  <h3>Your media library is empty</h3>
                  <p>Upload your first image or video to get started.</p>
                  <button
                    className="primary-button"
                    style={{ marginTop: "15px" }}
                    onClick={() => setActivePage("Create Post")}
                  >
                    <Plus size={17} />
                    Upload your first file
                  </button>
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                    gap: "20px",
                  }}
                >
                  {mediaItems.map((item) => (
                    <article
                      key={item.id}
                      className="composer-card"
                      style={{ padding: "12px", minWidth: 0 }}
                    >
                      <div
                        style={{
                          width: "100%",
                          aspectRatio: "4 / 3",
                          overflow: "hidden",
                          borderRadius: "10px",
                          background: "#171923",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {item.media_type === "video" ? (
                          <video
                            src={item.file}
                            controls
                            preload="metadata"
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                            }}
                          />
                        ) : (
                          <img
                            src={item.file}
                            alt={item.title}
                            loading="lazy"
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                            }}
                          />
                        )}
                      </div>

                      <div style={{ padding: "12px 3px 3px" }}>
                        <strong
                          title={item.title}
                          style={{
                            display: "block",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            marginBottom: "8px",
                          }}
                        >
                          {item.title}
                        </strong>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: "8px",
                            fontSize: "12px",
                            opacity: 0.7,
                          }}
                        >
                          <span>
                            {item.media_type === "video" ? "Video" : "Image"}
                          </span>
                          <span>
                            {(item.file_size / (1024 * 1024)).toFixed(2)} MB
                          </span>
                        </div>

                        <p style={{ fontSize: "12px", opacity: 0.65, marginTop: "8px" }}>
                          Uploaded: {new Date(item.uploaded_at).toLocaleDateString()}
                        </p>



{selectingMedia && (
  <button
    className="primary-button"
    style={{ width: "100%", marginTop: "10px" }}
    onClick={() => {
      setUploadedMedia(item);
      setFile(null);
      setSelectingMedia(false);
      setActivePage("Create Post");
      setNotice("Media selected from your library.");

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }}
  >
    <CheckCircle2 size={16} />
    Select this media
  </button>
)}

{selectingCarouselMedia && item.media_type === "image" && (
  <button
    className="primary-button"
    style={{ width: "100%", marginTop: "10px" }}
    onClick={() => {
      setSelectedCarouselMedia((previous) => {
        const alreadySelected = previous.some(
          (media) => media.id === item.id
        );

        if (alreadySelected) {
          return previous.filter((media) => media.id !== item.id);
        }

        if (previous.length >= 10) {
          setNotice("You can select a maximum of 10 images.");
          return previous;
        }

        return [...previous, item];
      });
    }}
  >
    {selectedCarouselMedia.some((media) => media.id === item.id)
      ? "Remove from carousel"
      : "Add to carousel"}
  </button>
)}





                        <button
                          className="secondary-button"
                          disabled={deletingId === item.id}
                          style={{
                            width: "100%",
                            marginTop: "8px",
                            color: "#ff6b6b",
                            borderColor: "#693c42",
                          }}
                          onClick={() => handleDeleteMedia(item.id)}
                        >
                          {deletingId === item.id ? (
                            "Deleting..."
                          ) : (
                            <>
                              <X size={15} />
                              Delete media
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <>
          {/* COMPOSER SECTION */}
          <div className="section-heading">

            <div>
              <h2>Create your content</h2>

              <p>
                Upload once and prepare your post for multiple platforms.
              </p>
            </div>

            <span className="draft-label">NEW POST</span>

          </div>

          <div className="composer-grid">

            {/* LEFT COLUMN */}
            <section className="composer-card">

              {/* MEDIA UPLOAD */}
              <div className="card-heading">

                <div>
                  <h3>
                    <Image size={18} />
                    Media upload
                  </h3>

                  <p>
                    Upload a video or image from your computer.
                  </p>
                </div>

               {(file || uploadedMedia) && ( 
                  <button
                    className="remove-file"
                    onClick={() => {
                      setFile(null);
                      setUploadedMedia(null);
                      setNotice("");

                      if (fileInputRef.current) {
                        fileInputRef.current.value = "";
                      }
                    }}
                  >
                    <X size={17} />
                  </button>
                )}

              </div>

              {/* UPLOAD AREA */}
              <div
                className={`upload-area ${
                  dragging ? "dragging" : ""
                } ${file || uploadedMedia ? "has-file" : ""}`}

                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}

                onDragLeave={() => setDragging(false)}

                onDrop={handleDrop}

                onClick={() => fileInputRef.current?.click()}
              >

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  hidden

                  onClick={(event) => event.stopPropagation()}

                  onChange={(event) => {
                    const selectedFile = event.target.files[0];

                    console.log("File selected:", selectedFile);

                    handleFile(selectedFile);
                  }}
                />
  
{selectedCarouselMedia.length >= 2 ? (
  <div className="file-preview" style={{ display: "block" }}>
    <strong>
      Instagram Carousel ({selectedCarouselMedia.length} images)
    </strong>

    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        gap: "8px",
        marginTop: "12px",
      }}
    >
      {selectedCarouselMedia.map((media, index) => (
        <div key={media.id} style={{ position: "relative" }}>
          <img
  src={media.file}
  alt={`Carousel preview ${index + 1}`}
  onClick={() => {
    setPreviewCarouselIndex(index);
    setShowMediaPreview(true);
  }}
  style={{
    width: "100%",
    aspectRatio: "1",
    objectFit: "contain",
    display: "block",
    cursor: "zoom-in",
    background: "#08090f",
  }}
/>
          <span
            style={{
              position: "absolute",
              top: "5px",
              left: "5px",
              background: "#111827",
              color: "white",
              borderRadius: "5px",
              padding: "2px 6px",
              fontSize: "11px",
            }}
          >
            {index + 1}
          </span>
        </div>
      ))}
    </div>
  </div>
) : (file && previewUrl) || uploadedMedia ? (
  <div className="file-preview">
    {isVideo ? (
      <video
        src={file && previewUrl ? previewUrl : uploadedMedia.file}
        controls
      />
    ) : (
      <img
        src={file && previewUrl ? previewUrl : uploadedMedia.file}
        alt="Upload preview"
      />
    )}

    <div className="file-details">
      <strong>{file?.name || uploadedMedia?.title}</strong>
      <span>
        {((file?.size ?? uploadedMedia?.file_size ?? 0) / (1024 * 1024)).toFixed(2)} MB
      </span>
    </div>

    <span className="file-ready">
      {uploading ? "Uploading..." : uploadedMedia ? (
        <>
          <CheckCircle2 size={15} /> Uploaded
        </>
      ) : "Selected"}
    </span>
  </div>
) : (
  <>
    <div className="upload-icon">
      <UploadCloud size={30} />
    </div>

    <h4>Drop your content here</h4>
    <p>
      or <span>browse files</span> from your computer
    </p>

    <div className="upload-formats">
      <span>MP4</span>
      <span>MOV</span>
      <span>PNG</span>
      <span>JPG</span>
    </div>

    <small>Images and videos supported</small>
  </>
)}


              </div>
<button
  type="button"
  className="media-library-toggle"
  onClick={() => {
    setSelectingMedia(true);
    setActivePage("Media Library");
  }}
>
  <Image size={17} />
  Choose from Media Library
</button>

<button
  className="secondary-button"
  style={{ width: "100%", marginTop: "10px" }}
  onClick={() => {
    setSelectingCarouselMedia(true);
    setSelectingMedia(false);
    setSelectedCarouselMedia([]);
    setActivePage("Media Library");
  }}
>
  <Image size={17} />
  Select Carousel Images (2–10)
</button>






              <div className="card-divider" />

              {/* PLATFORM SELECTION */}
              <div className="card-heading platform-heading">

                <div>
                  <h3>
                    <Send size={18} />
                    Select platforms
                  </h3>

                  <p>
                    Choose where you want your content to appear.
                  </p>
                </div>

                <span className="selected-count">
                  {selectedPlatforms.length} selected
                </span>

              </div>

              <div className="platform-grid">

                {platforms.map((platform) => {
                  const Icon = platform.icon;

                  const selected = selectedPlatforms.includes(
                    platform.id
                  );

                  return (
                    <button
                      key={platform.id}
                      className={`platform-option ${
                        selected ? "selected" : ""
                      }`}
                      onClick={() => togglePlatform(platform.id)}
                    >

                      <Icon
                        size={23}
                        style={{ color: platform.color }}
                      />

                      <span>{platform.name}</span>

                      <div className="platform-checkbox">
                        {selected && (
                          <CheckCircle2 size={15} />
                        )}
                      </div>

                    </button>
                  );
                })}

              </div>

              <div className="card-divider" />

              {/* CAPTION */}
              <div className="card-heading">

                <div>
                  <h3>
                    <Hash size={18} />
                    Caption and description
                  </h3>

                  <p>
                    Write something engaging for your audience.
                  </p>
                </div>

              </div>

              <textarea
                className="caption-input"
                placeholder="Write your caption here... Add hashtags to increase discoverability."
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                maxLength={2200}
              />

              <div className="caption-footer">

                <span>
                  <Sparkles size={14} />
                  AI caption generation coming soon
                </span>

                <span>{caption.length}/2200</span>

              </div>

              <ComposerCheck
                file={file}
                previewUrl={previewUrl}
                caption={caption}
                platforms={selectedPlatforms}
                busy={youtubeUploading || instagramPublishing}
              />

{/* YOUTUBE VIDEO DETAILS */}
{selectedPlatforms.includes("youtube") && (
  <>
    <div className="card-divider" />

    <div className="card-heading">
      <div>
        <h3>
          <PlayCircle size={18} />
          YouTube video details
        </h3>
        <p>Customize how your video appears on YouTube.</p>
      </div>
    </div>

    <div className="schedule-fields">
      <label style={{ gridColumn: "1 / -1" }}>
        YouTube channel

        <select
          value={selectedYoutubeAccountId}
          onChange={(event) =>
            setSelectedYoutubeAccountId(event.target.value)
          }
        >
          <option value="">Select a channel</option>

          {youtubeAccounts.map((account) => (
            <option key={account.id} value={String(account.id)}>
              {account.channel_title}
            </option>
          ))}
        </select>
      </label>

      <label style={{ gridColumn: "1 / -1" }}>
        Video title

        <input
          type="text"
          value={youtubeTitle}
          onChange={(event) => setYoutubeTitle(event.target.value)}
          placeholder="Enter your YouTube video title"
          maxLength={100}
        />
      </label>

      <label style={{ gridColumn: "1 / -1" }}>
        Video description

        <textarea
          className="caption-input"
          value={youtubeDescription}
          onChange={(event) =>
            setYoutubeDescription(event.target.value)
          }
          placeholder="Write your YouTube video description..."
          maxLength={5000}
          rows={5}
        />
      </label>

      <label style={{ gridColumn: "1 / -1" }}>
        Video visibility

        <select
          value={youtubePrivacy}
          onChange={(event) => setYoutubePrivacy(event.target.value)}
        >
          <option value="private">Private</option>
          <option value="unlisted">Unlisted</option>
          <option value="public">Public</option>
        </select>
      </label>
    </div>

    {youtubeAccounts.length === 0 && (
      <p className="integration-warning">
        <AlertCircle size={15} />
        No YouTube channel connected. Connect one in Settings first.
      </p>
    )}
  </>
)}




{/* INSTAGRAM IMAGE DETAILS */}
{selectedPlatforms.includes("instagram") && (
  <>
    <div className="card-divider" />

    <div className="card-heading">
      <div>
        <h3>
          <Instagram size={18} />
          Instagram post details
        </h3>
        <p>Choose the Instagram account for your image post.</p>
      </div>
    </div>

    <div className="schedule-fields">
      <label style={{ gridColumn: "1 / -1" }}>
        Instagram account

        <select
          value={selectedInstagramAccountId}
          onChange={(event) =>
            setSelectedInstagramAccountId(event.target.value)
          }
        >
          <option value="">Select an Instagram account</option>

          {instagramAccounts.map((account) => (
            <option key={account.id} value={String(account.id)}>
              @{account.username}
            </option>
          ))}
        </select>
      </label>
    </div>

    {instagramAccounts.length === 0 && (
      <p className="integration-warning">
        <AlertCircle size={15} />
        No Instagram account connected. Connect one in Settings first.
      </p>
    )}

    <p className="integration-warning">
  {isVideo
    ? "Videos will be published as Instagram Reels."
    : "Images will be published as Instagram image posts."}
</p>
  </>
)}



              <div className="card-divider" />

              {/* PUBLISHING OPTIONS */}
              <div className="card-heading">

                <div>
                  <h3>
                    <CalendarDays size={18} />
                    Publishing options
                  </h3>

                  <p>
                    Choose when your content should be published.
                  </p>
                </div>

              </div>

              <div className="publishing-options">

                <button
                  className={`publishing-option ${
                    publishingMode === "now" ? "selected" : ""
                  }`}
                  onClick={() => setPublishingMode("now")}
                >

                  <Send size={19} />

                  <span>
                    <strong>Publish now</strong>
                    <small>Post as soon as possible</small>
                  </span>

                  <div className="radio-dot" />

                </button>

                <button
                  className={`publishing-option ${
                    publishingMode === "schedule" ? "selected" : ""
                  }`}
                  onClick={() => setPublishingMode("schedule")}
                >

                  <Clock3 size={19} />

                  <span>
                    <strong>Schedule</strong>
                    <small>Choose a future date and time</small>
                  </span>

                  <div className="radio-dot" />

                </button>

              </div>

              {/* SCHEDULING FIELDS */}
              {publishingMode === "schedule" && (

                <div className="schedule-fields">

                  <label>
                    Date

                    <input
                      type="date"
                      value={scheduledDate}
                      onChange={(event) =>
                        setScheduledDate(event.target.value)
                      }
                      min={new Date().toLocaleDateString("en-CA")}
                    />
                  </label>

                  <label>
                    Time

                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(event) =>
                        setScheduledTime(event.target.value)
                      }
                    />
                  </label>

                </div>

              )}

              {/* STATUS NOTICE */}
              {notice && (

                <div className="notice">
                  <AlertCircle size={17} />
                  <span>{notice}</span>
                </div>

              )}

              {/* ACTION BUTTONS */}
              <div className="submit-row">

                <button
                  className="secondary-button"
                  onClick={clearComposer}
                >
                  Clear
                </button>

              <button
  className="primary-button publish-button"
  onClick={() => {
    if (publishingMode !== "now") {
      handleSubmit();
      return;
    }

    if (selectedPlatforms.length > 1) {
      setNotice(
        "Please select only one platform for immediate publishing."
      );
      return;
    }

    if (selectedPlatforms.includes("youtube")) {
      handleYouTubePublish();
      return;
    }

    if (selectedPlatforms.includes("instagram")) {
  if (selectedCarouselMedia.length >= 2) {
    handleInstagramCarouselPublish();
  } else if (uploadedMedia?.media_type === "video") {
    handleInstagramReelPublish();
  } else {
    handleInstagramPublish();
  }
  return;
}

    handleSubmit();
  }}
  disabled={
    uploading ||
    savingPost ||
    youtubeUploading ||
    instagramPublishing
  }
>
  {youtubeUploading ? (
    "Uploading to YouTube..."
  ) : instagramPublishing ? (
    "Publishing to Instagram..."
  ) : savingPost ? (
    "Saving..."
  ) : (
    <>
      {publishingMode === "schedule" ? (
        <CalendarDays size={17} />
      ) : selectedPlatforms.includes("youtube") ? (
        <PlayCircle size={17} />
      ) : (
        <Send size={17} />
      )}

      {publishingMode === "schedule"
        ? "Schedule post"
        : selectedPlatforms.includes("youtube")
        ? "Publish to YouTube"
        : selectedPlatforms.includes("instagram")
        ? selectedCarouselMedia.length >= 2
        ? "Publish carousel to Instagram"
        : uploadedMedia?.media_type === "video"
        ? "Publish Reel to Instagram"
        : "Publish image to Instagram"
        : "Save as draft"}
    </>
  )}
</button>

              </div>

              <p className="integration-warning">
                <AlertCircle size={15} />
                Social accounts are not connected yet. Preparing a post does not publish it.
              </p>

            </section>

            {/* RIGHT COLUMN */}
            <aside className="right-column">

              {/* CONNECTED ACCOUNTS */}
              <div className="side-card">

                <div className="side-card-heading">

                  <div>
                    <h3>Connected accounts</h3>
                    <p>Manage your social platforms.</p>
                  </div>

                  <button className="small-icon-button" aria-label="Manage accounts" onClick={() => setActivePage("Settings")}>
                    <Plus size={18} />
                  </button>

                </div>

                <div className="connected-list">

                  {platforms.map((platform) => {
                    const Icon = platform.icon;
              const names =
                platform.id === "youtube"
                  ? youtubeAccounts.map((x) => x.channel_title)
                  : platform.id === "instagram"
                    ? instagramAccounts.map((x) => `@${x.username}`)
                    : [];

                    return (
                      <div
                        className="connected-account"
                        key={platform.id}
                      >

                        <div className="account-icon">
                          <Icon
                            size={21}
                            style={{ color: platform.color }}
                          />
                        </div>

                        <div className="account-info">
                          <strong>{platform.name}</strong>
                          <span>{names.length ? names.join(", ") : "Not connected"}</span>
                        </div>

                        <span className={names.length ? "connected-dot" : "disconnected-dot"} />

                      </div>
                    );
                  })}

                </div>

                <button
                  className="connect-all-button"
                  onClick={() => setActivePage("Settings")}
                >
                  <Link2 size={16} />
                  Manage accounts
                </button>

              </div>

              {/* POST PREVIEW */}
              <div className="side-card preview-card">

                <div className="side-card-heading">

                  <div>
                    <h3>Post preview</h3>
                    <p>Preview your uploaded content.</p>
                  </div>

                  <Eye size={18} />

                </div>

             <div className="preview-window">

  {selectedCarouselMedia.length >= 2 ? (

    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        gap: "5px",
        padding: "8px",
      }}
    >
      {selectedCarouselMedia.map((media, index) => (
        <div
          key={media.id}
          style={{
            position: "relative",
            overflow: "hidden",
            borderRadius: "8px",
          }}
        >
         
<img
  src={media.file}
  alt={`Carousel preview ${index + 1}`}
  onClick={() => {
    setPreviewCarouselIndex(index);
    setShowMediaPreview(true);
  }}
  style={{
    width: "100%",
    aspectRatio: "1",
    objectFit: "contain",
    display: "block",
    cursor: "zoom-in",
    background: "#08090f",
  }}
/>


          <span
            style={{
              position: "absolute",
              top: "6px",
              left: "6px",
              background: "#111827",
              color: "white",
              padding: "3px 7px",
              borderRadius: "5px",
              fontSize: "11px",
            }}
          >
            {index + 1}
          </span>
        </div>
      ))}
    </div>

  ) : (file && previewUrl) || uploadedMedia ? (

    isVideo ? (
      <video
        src={file && previewUrl ? previewUrl : uploadedMedia.file}
        controls
        onClick={() => setShowMediaPreview(true)}
      />
    ) : (
      <img
        src={file && previewUrl ? previewUrl : uploadedMedia.file}
        alt="Post preview"
        onClick={() => setShowMediaPreview(true)}
        style={{ cursor: "zoom-in" }}
      />
    )

  ) : (

    <div className="empty-preview">
      <div className="preview-placeholder-icon">
        <FileVideo2 size={30} />
      </div>

      <strong>Your content will appear here</strong>

      <span>
        Upload an image or video to see a preview.
      </span>
    </div>

  )}

</div>



{showMediaPreview &&
  (selectedCarouselMedia.length >= 2 ||
    (file && previewUrl) ||
    uploadedMedia) && (
    <div
      className="media-lightbox"
      onClick={() => setShowMediaPreview(false)}
    >
      <button
        className="lightbox-close"
        onClick={() => setShowMediaPreview(false)}
      >
        <X size={26} />
      </button>

      <div
        className="lightbox-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "15px",
        }}
      >
        {selectedCarouselMedia.length >= 2 ? (
          <>
            <img
              src={
                selectedCarouselMedia[previewCarouselIndex]?.file
              }
              alt={`Carousel image ${previewCarouselIndex + 1}`}
              style={{
                maxWidth: "85vw",
                maxHeight: "75vh",
                width: "auto",
                height: "auto",
                objectFit: "contain",
                borderRadius: "10px",
              }}
            />

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "25px",
              }}
            >
              <button
                className="secondary-button"
                disabled={previewCarouselIndex === 0}
                onClick={() =>
                  setPreviewCarouselIndex((index) =>
                    Math.max(0, index - 1)
                  )
                }
              >
                Previous
              </button>

              <strong>
                {previewCarouselIndex + 1} / {selectedCarouselMedia.length}
              </strong>

              <button
                className="secondary-button"
                disabled={
                  previewCarouselIndex ===
                  selectedCarouselMedia.length - 1
                }
                onClick={() =>
                  setPreviewCarouselIndex((index) =>
                    Math.min(
                      selectedCarouselMedia.length - 1,
                      index + 1
                    )
                  )
                }
              >
                Next
              </button>
            </div>
          </>
        ) : isVideo ? (
          <video
            src={file && previewUrl ? previewUrl : uploadedMedia.file}
            controls
            autoPlay
          />
        ) : (
          <img
            src={file && previewUrl ? previewUrl : uploadedMedia.file}
            alt="Full media preview"
          />
        )}
      </div>
    </div>
  )}




                <div className="preview-caption">

                  <div className="preview-user-avatar">S</div>

                  <div>
                    <strong>My Social Account</strong>

                    <p>
                      {caption || "Your caption will appear here..."}
                    </p>
                  </div>

                </div>

                <div className="preview-platforms">

                  {selectedPlatforms.length > 0 ? (

                    selectedPlatforms.map((id) => {
                      const platform = platforms.find(
                        (item) => item.id === id
                      );

                      const Icon = platform.icon;

                      return (
                        <span key={id}>
                          <Icon size={15} />
                          {platform.name}
                        </span>
                      );
                    })

                  ) : (

                    <span>
                      Select platforms to see them here.
                    </span>

                  )}

                </div>

              </div>

              {/* TIP CARD */}
              <div className="tip-card">

                <div className="tip-icon">
                  <Sparkles size={20} />
                </div>

                <strong>Coming next: AI tools</strong>

                <p>
                  Generate captions, hashtags and platform-specific descriptions automatically.
                </p>

              </div>

            </aside>

          </div>

            </>
          )}

          {/* FOOTER */}
          <footer className="footer">

            <span>SocialFlow © 2026</span>

            <span>
              Personal publishing workspace · Local development
            </span>

          </footer>

        </div>

      </main>

    </div>
  );
}

export default App;
