import { Navigate, Route, Routes } from "react-router-dom";
import { useEffect, useState } from "react";
import { api } from "./api";
import GalleryHome from "./pages/GalleryHome";
import AlbumsPage from "./pages/AlbumsPage";
import AlbumPage from "./pages/AlbumPage";
import PhotoPage from "./pages/PhotoPage";
import AdminLogin from "./pages/admin/AdminLogin";
import AdminDashboard from "./pages/admin/AdminDashboard";

function AdminGuard() {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    api("/api/auth/me")
      .then((res) => setAuthenticated(res.authenticated))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="center">加载中...</div>;
  if (!authenticated) return <Navigate to="/admin/login" replace />;
  return <AdminDashboard />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<GalleryHome />} />
      <Route path="/albums" element={<AlbumsPage />} />
      <Route path="/album/:slug" element={<AlbumPage />} />
      <Route path="/photo/:slug" element={<PhotoPage />} />
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin" element={<AdminGuard />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
