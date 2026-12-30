import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Library from "./pages/Library";
import Create from "./pages/Create";
import SetPage from "./pages/SetPage";
import QuizPage from "./pages/Quiz";
import MindMapPage from "./pages/MindMap";
import ChatPage from "./pages/Chat";
import { ToastProvider } from "./components/ui";

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/create" element={<Create />} />
        <Route path="/set/:id/quiz" element={<QuizPage />} />
        <Route path="/set/:id/mindmap" element={<MindMapPage />} />
        <Route path="/set/:id/chat" element={<ChatPage />} />
        <Route element={<Layout />}>
          <Route path="/home" element={<Home />} />
          <Route path="/library" element={<Library />} />
          <Route path="/set/:id" element={<SetPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </ToastProvider>
  );
}
