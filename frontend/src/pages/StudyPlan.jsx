import React, { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { jsPDF } from "jspdf";
import { Loader2, Download } from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import toast from "react-hot-toast";

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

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

export default function StudyPlan() {
  const { user } = useAuth();
  const [subjects, setSubjects] = useState("");
  const [priority, setPriority] = useState("balanced");
  const [notes, setNotes] = useState("");
  const [days, setDays] = useState(() =>
    Object.fromEntries(
      DAYS.map((d) => [d, { checked: false, start: "08:00", end: "10:00" }]),
    ),
  );
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const planRef = useRef(null);

  const toggleDay = (day) => {
    setDays((d) => ({ ...d, [day]: { ...d[day], checked: !d[day].checked } }));
  };

  const setTime = (day, field, value) => {
    setDays((d) => ({ ...d, [day]: { ...d[day], [field]: value } }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const selected = DAYS.filter((d) => days[d].checked);
    if (selected.length === 0) {
      setError("Please select at least one day you are available to study.");
      return;
    }
    for (const d of selected) {
      if (days[d].start >= days[d].end) {
        setError(
          `Please check your times for ${d}. The end time must be after the start time.`,
        );
        return;
      }
    }

    setLoading(true);
    setPlan(null);
    try {
      const { data } = await api.post("/study-plan", {
        subjects,
        priority,
        notes,
        schedule: selected.map((d) => ({
          day: d,
          start: days[d].start,
          end: days[d].end,
        })),
      });
      if (data.error) {
        setError(data.error);
      } else {
        setPlan(data.plan);
        setTimeout(
          () =>
            planRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            }),
          200,
        );
      }
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          "Something went wrong generating your timetable.",
      );
    } finally {
      setLoading(false);
    }
  };

  const downloadPlan = () => {
    const planContentEl = document.getElementById("planContent");
    if (!planContentEl) {
      toast.error(
        "No timetable to download yet. Please generate a study plan first.",
      );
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
    doc.text("StudyCompanion - Weekly Study Timetable", margin, 18);
    y = 40;

    const date = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
    doc.setTextColor(107, 114, 128);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("Generated on: " + date, margin, y);
    y += 6;
    doc.text("Prepared for: " + (user?.full_name || ""), margin, y);
    y += 10;

    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 8;

    const elements = planContentEl.querySelectorAll("h1, h2, h3, p, li, hr");
    elements.forEach((el) => {
      const tag = el.tagName.toLowerCase();
      const text = el.innerText.trim();
      if (!text) return;

      if (tag === "h1") {
        checkPage(12);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(13);
        doc.setTextColor(30, 27, 75);
        wrapText(text, usableWidth, 7);
        y += 2;
      } else if (tag === "h2") {
        checkPage(10);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(30, 27, 75);
        wrapText(text, usableWidth, 6);
        y += 2;
      } else if (tag === "h3") {
        checkPage(10);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(99, 102, 241);
        wrapText(text, usableWidth, 6);
        y += 1;
      } else if (tag === "li") {
        checkPage(6);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(55, 65, 81);
        wrapText("  - " + text, usableWidth, 5);
      } else if (tag === "p") {
        checkPage(6);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(55, 65, 81);
        wrapText(text, usableWidth, 5);
        y += 2;
      } else if (tag === "hr") {
        checkPage(6);
        doc.setDrawColor(220, 220, 220);
        doc.line(margin, y, pageWidth - margin, y);
        y += 5;
      }
    });

    checkPage(10);
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text("Downloaded from StudyCompanion", margin, y);

    addWatermark(doc);
    doc.save(
      "StudyCompanion_Timetable_" +
        (user?.full_name?.split(" ")[0] || "Student") +
        ".pdf",
    );
    toast.success("Study timetable downloaded.");
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">
          Study Plan Generator
        </h1>
        <p className="mt-1 text-muted-foreground">
          Tell StudyCompanion exactly when you are free to study and it will
          build a personalised timetable around your schedule.
        </p>
      </div>

      {loading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary-light/90 p-8">
          <div className="w-full max-w-sm rounded-2xl bg-white p-8 text-center shadow-soft">
            <Loader2 className="mx-auto mb-4 h-10 w-10 animate-spin text-primary" />
            <p className="font-display text-lg font-semibold">
              Building your timetable...
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              The AI is analysing your schedule and subjects. This usually takes
              10 to 20 seconds.
            </p>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Generate Your Study Plan</CardTitle>
        </CardHeader>
        <CardContent>
          {error && (
            <Alert variant="error" className="mb-4">
              {error}
            </Alert>
          )}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <Label htmlFor="subjects">Your Subjects</Label>
              <Textarea
                id="subjects"
                rows={3}
                required
                placeholder="Enter your subjects separated by commas. Example: Data Structures, Operating Systems, Computer Networks, Database Management"
                value={subjects}
                onChange={(e) => setSubjects(e.target.value)}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                List all the subjects you are currently studying this semester.
              </p>
            </div>

            <div>
              <Label>Your Available Study Days &amp; Times</Label>
              <p className="mb-2 text-xs text-muted-foreground">
                For each day you are free to study, tick the day and set your
                available time window.
              </p>
              <div className="overflow-hidden rounded-xl border border-border">
                {DAYS.map((day, i) => (
                  <div
                    key={day}
                    className={cn(
                      "flex flex-wrap items-center gap-3 p-3",
                      i !== DAYS.length - 1 && "border-b border-border",
                      days[day].checked && "bg-primary-light",
                    )}>
                    <label className="flex min-w-[110px] items-center gap-2 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        className="h-4.5 w-4.5 accent-primary"
                        checked={days[day].checked}
                        onChange={() => toggleDay(day)}
                      />
                      {day}
                    </label>
                    {days[day].checked && (
                      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground animate-fade-in">
                        <span className="flex items-center gap-1.5">
                          From
                          <input
                            type="time"
                            className="rounded-md border-2 border-input px-2 py-1 text-sm"
                            value={days[day].start}
                            onChange={(e) =>
                              setTime(day, "start", e.target.value)
                            }
                          />
                        </span>
                        <span className="flex items-center gap-1.5">
                          To
                          <input
                            type="time"
                            className="rounded-md border-2 border-input px-2 py-1 text-sm"
                            value={days[day].end}
                            onChange={(e) =>
                              setTime(day, "end", e.target.value)
                            }
                          />
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Select at least one day to continue.
              </p>
            </div>

            <div>
              <Label htmlFor="priority">Study Priority</Label>
              <Select
                id="priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}>
                <option value="balanced">
                  Balanced: spread all subjects equally
                </option>
                <option value="weak">Focus on weak subjects more</option>
                <option value="exam">
                  Exam mode: prioritise upcoming exams
                </option>
              </Select>
              <p className="mt-1 text-xs text-muted-foreground">
                This tells the AI how to distribute your study time.
              </p>
            </div>

            <div>
              <Label htmlFor="notes">
                Any Additional Notes?{" "}
                <span className="font-normal text-muted-foreground">
                  (Optional)
                </span>
              </Label>
              <Input
                id="notes"
                placeholder="e.g. I have a Maths exam next Friday, skip Sundays for church"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading
                ? "Generating your timetable..."
                : "Generate My Study Timetable"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {plan && (
        <Card ref={planRef}>
          <CardHeader>
            <CardTitle>Your Personalised Study Timetable</CardTitle>
          </CardHeader>
          <CardContent>
            <div id="planContent" className="markdown-body">
              <ReactMarkdown>{plan}</ReactMarkdown>
            </div>
            <div className="mt-6 flex justify-end border-t border-border pt-4">
              <Button onClick={downloadPlan} variant="default">
                <Download className="h-4 w-4" /> Download as PDF
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
