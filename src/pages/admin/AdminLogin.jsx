import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api";

export default function AdminLogin() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "admin", password: "admin123" });
  const [error, setError] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    try {
      await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(form)
      });
      navigate("/admin");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="admin-auth-wrap">
      <form className="admin-auth-card" onSubmit={onSubmit}>
        <h1>后台登录</h1>
        <input
          placeholder="用户名"
          value={form.username}
          onChange={(e) => setForm((prev) => ({ ...prev, username: e.target.value }))}
        />
        <input
          type="password"
          placeholder="密码"
          value={form.password}
          onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
        />
        {error ? <p className="error">{error}</p> : null}
        <button type="submit">登录</button>
      </form>
    </div>
  );
}
