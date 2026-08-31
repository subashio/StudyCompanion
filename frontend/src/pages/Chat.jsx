import React, { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { jsPDF } from "jspdf";
import {
  Send,
  Trash2,
  Download,
  GraduationCap,
  DotIcon,
  Eclipse,
  Ellipsis,
  Paperclip,
} from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "../components/ui/dialog";
import toast from "react-hot-toast";

function addWatermark(doc) {
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.saveGraphicsState();
    doc.setGState(new doc.GState({ opacity: 0.08 }));
    doc.setTextColor(120, 120, 120);
    doc.setFontSize(68);
    doc.setFont("helvetica", "bold");
    doc.text("StudyCompanion", pageWidth / 2, pageHeight * 0.35, {
      align: "center",
      angle: 30,
      charSpace: 8,
    });
    doc.text("StudyCompanion", pageWidth / 2, pageHeight * 0.72, {
      align: "center",
      angle: 30,
      charSpace: 8,
    });
    doc.restoreGraphicsState();
  }
}

export default function Chat() {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]); // {role: 'user'|'bot', text}
  const [input, setInput] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [sending, setSending] = useState(false);
  const fileInputRef = useRef(null);
  const conversationHistory = useRef([]); // [{question, response}]
  const chatBoxRef = useRef(null);
  const [showHistory, setShowHistory] = useState(false);
  const firstName = user?.full_name?.split(" ")[0] || "";

  useEffect(() => {
    api.get("/chat/history").then(({ data }) => {
      const history = data.history || [];
      conversationHistory.current = history;
      setMessages(
        history.flatMap((entry) => [
          { role: "user", text: entry.question },
          { role: "bot", text: entry.response },
        ]),
      );
    });
  }, []);

  useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const sendQuestion = async () => {
    const question = input.trim();
    if (!question && !selectedFile) return;

    const file = selectedFile;
    const displayText = question || `Summarize this document: ${file.name}`;

    setMessages((m) => [
      ...m,
      {
        role: "user",
        text: displayText,
        fileName: file?.name || null,
      },
    ]);
    setInput("");
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setSending(true);

    try {
      const formData = new FormData();
      formData.append("question", question);
      formData.append("history", JSON.stringify(conversationHistory.current));
      if (file) {
        formData.append("file", file);
      }

      const { data } = await api.post("/ask", formData);

      const botResponse =
        data.response || "Sorry, I could not get a response. Please try again.";

      setMessages((m) => [...m, { role: "bot", text: botResponse }]);

      conversationHistory.current = [
        ...conversationHistory.current,
        { question: displayText, response: botResponse },
      ];
    } catch (error) {
      const message =
        error?.response?.data?.error ||
        "A network error occurred. Please check your connection and try again.";

      setMessages((m) => [
        ...m,
        {
          role: "bot",
          text: message,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const maxSize = 50 * 1024 * 1024;
    if (file.size > maxSize) {
      toast.error("File is too large. Maximum size is 50 MB.");
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
  };

  const removeSelectedFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") sendQuestion();
  };

  const clearChat = async () => {
    try {
      const { data } = await api.post("/clear-chat");
      if (data.ok) {
        conversationHistory.current = [];
        setMessages([
          {
            role: "bot",
            text: "Your chat history has been cleared. Feel free to start a fresh conversation!",
          },
        ]);
        toast.success("Chat history cleared.");
      }
    } catch {
      toast.error("Failed to clear chat history. Please try again.");
    }
  };

  const downloadHistory = () => {
    if (messages.length === 0) {
      toast.error("No chat history to download.");
      return;
    }

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 15;
    const usableWidth = pageWidth - margin * 2;
    let y = 20;

    const checkPage = (needed) => {
      if (y + needed > 270) {
        doc.addPage();
        y = 20;
      }
    };
    const wrapText = (text, maxWidth, lineHeight) => {
      const lines = doc.splitTextToSize(String(text), maxWidth);
      lines.forEach((line) => {
        checkPage(lineHeight);
        doc.text(line, margin, y);
        y += lineHeight;
      });
    };

    doc.setFillColor(99, 102, 241);
    doc.rect(0, 0, pageWidth, 30, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("StudyCompanion - Chat History", margin, 18);
    y = 40;

    const date = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
    doc.setTextColor(107, 114, 128);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("Downloaded on: " + date, margin, y);
    y += 6;
    doc.text("Prepared for: " + (user?.full_name || ""), margin, y);
    y += 10;

    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 8;

    messages.forEach((msg) => {
      if (msg.role === "user") {
        checkPage(12);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(99, 102, 241);
        doc.text("You:", margin, y);
        y += 5;
        doc.setFont("helvetica", "normal");
        doc.setTextColor(55, 65, 81);
        wrapText(msg.text, usableWidth, 5);
        y += 3;
      } else {
        checkPage(12);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(16, 185, 129);
        doc.text("StudyCompanion:", margin, y);
        y += 5;
        doc.setFont("helvetica", "normal");
        doc.setTextColor(55, 65, 81);
        wrapText(msg.text, usableWidth, 5);
        y += 3;
        checkPage(4);
        doc.setDrawColor(235, 235, 235);
        doc.line(margin, y, pageWidth - margin, y);
        y += 5;
      }
    });

    checkPage(10);
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text("Downloaded from StudyCompanion", margin, y);

    addWatermark(doc);
    doc.save("StudyCompanion_Chat_History.pdf");
    toast.success("Chat history downloaded.");
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div className=" flex flex-col gap-2 rounded-2xl border border-border bg-card p-6 shadow-soft">
        <div className=" flex flex-row justify-center items-center gap-2">
          <h1 className="font-display text-3xl font-semibold">
            AI Study Assistant
          </h1>
          <Button
            variant="ghost"
            onClick={() => setShowHistory(true)}
            className="ml-auto flex items-center gap-2 p-0 px-3 text-sm font-medium">
            <Ellipsis />
          </Button>
        </div>
        <p className="mt-1 text-muted-foreground">
          Ask any academic or educational question and get an intelligent
          response instantly. StudyCompanion adapts to your level whether you
          are in high school, university, or learning on your own.
        </p>

        {showHistory && (
          <Dialog open={showHistory} onOpenChange={setShowHistory}>
            <DialogContent className="sm:max-w-sm">
              <div className="flex flex-col gap-2">
                <div className="mb-5">
                  <h2 className="text-lg font-semibold text-foreground">
                    Manage Chat History
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    Download your conversations for future reference or clear
                    your saved chat history.
                  </p>
                </div>
                <button
                  onClick={() => {
                    clearChat();
                    setShowHistory(false);
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50">
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear History
                </button>

                <button
                  onClick={downloadHistory}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-primary/40 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary-light">
                  <Download className="h-3.5 w-3.5" />
                  Download History
                </button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="flex flex-col rounded-2xl gap-10 border border-border bg-card shadow-soft">
        <div
          ref={chatBoxRef}
          className="thin-scroll flex max-h-[55vh]  min-h-[320px] flex-col gap-4 overflow-y-auto p-5">
          <BotBubble>
            Hello <strong>{firstName}</strong>! I’m your StudyCompanion AI
            Assistant. Ask questions, explore concepts, and get personalized
            explanations designed to make learning simpler and smarter.
          </BotBubble>

          {messages.map((m, i) =>
            m.role === "user" ? (
              <UserBubble key={i} text={m.text} fileName={m.fileName} />
            ) : (
              <BotBubble key={i}>
                <ReactMarkdown>{m.text}</ReactMarkdown>
              </BotBubble>
            ),
          )}

          {sending && <TypingBubble />}
        </div>

        <div className="border-t border-primary-light p-4">
          {selectedFile && (
            <div className="mb-2 flex items-center justify-between rounded-md border bg-muted px-3 py-2 text-sm">
              <span className="truncate">📎 {selectedFile.name}</span>
              <button
                type="button"
                onClick={removeSelectedFile}
                className="ml-2 text-muted-foreground hover:text-foreground"
                aria-label="Remove selected file">
                ×
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.xls,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif"
              onChange={handleFileChange}
            />

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
              aria-label="Attach document">
              <Paperclip className="h-4 w-4" />
            </Button>

            <input
              className="h-11 flex-1 rounded-md border-2 border-input bg-white px-3.5 text-sm focus-visible:outline-none focus-visible:border-primary"
              placeholder={
                selectedFile
                  ? "Ask something about this file (or leave blank to summarize)..."
                  : "Type your academic question here..."
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              autoComplete="off"
            />

            <Button
              onClick={sendQuestion}
              disabled={sending || (!input.trim() && !selectedFile)}
              size="icon"
              aria-label="Send">
              <Send className="h-4 w-4" />
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Attach PDF, Word, PowerPoint, Excel, text, or image files. Leave the
            message empty to generate an AI summary.
          </p>
        </div>
      </div>
    </div>
  );
}

function UserBubble({ text, fileName }) {
  return (
    <div className="flex items-start justify-end gap-2.5">
      <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">
        {fileName && (
          <div className="mb-1 flex items-center gap-1 text-xs opacity-90">
            📎 {fileName}
          </div>
        )}
        {text}
      </div>
      <div className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
        You
      </div>
    </div>
  );
}

function BotBubble({ children }) {
  return (
    <div className="flex items-start gap-2.5 animate-fade-in">
      <div className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-primary-light text-primary">
        <GraduationCap className="h-4.5 w-4.5" />
      </div>
      <div className="markdown-body max-w-sm rounded-2xl rounded-tl-sm bg-muted px-4 py-2.5 text-sm">
        {children}
      </div>
    </div>
  );
}

function TypingBubble() {
  return (
    <div className="flex items-start gap-2.5">
      <div className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-primary-light text-primary">
        <GraduationCap className="h-4.5 w-4.5" />
      </div>
      <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm bg-muted px-4 py-3.5">
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
      </div>
    </div>
  );
}
