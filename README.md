# GUIDANCE Admin Prototype v0.1

前端：Vite + React + Tailwind（無後端，localStorage 暫存）

## 免指令部署（Vercel）
1. 在 GitHub 建立空的 Repository（例如 `guidance-admin-proto-v01`）。
2. 進入該 Repo → **Add file → Upload files**，上傳本專案所有檔案（`package.json`, `index.html`, `src/` 等）。
3. 到 Vercel → **New Project** → 連結剛才的 GitHub Repo。
4. 建置設定（若未自動帶入）：
   - Framework: **Vite**
   - Build Command: **npm run build**
   - Output Directory: **dist**
5. 點 **Deploy**，完成後會給你一個公開網址。

## 本機預覽（可選）
- `npm install`
- `npm run dev` → 預設 http://localhost:5173

