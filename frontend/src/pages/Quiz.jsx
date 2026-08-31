import React, { useState } from "react";
import { jsPDF } from "jspdf";
import { Loader2, Download, RotateCcw, Plus } from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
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

const STAGE = {
  SETUP: "setup",
  LOADING: "loading",
  QUIZ: "quiz",
  RESULTS: "results",
};

export default function Quiz() {
  const { user } = useAuth();
  const [stage, setStage] = useState(STAGE.SETUP);

  const [level, setLevel] = useState("High School");
  const [numQuestions, setNumQuestions] = useState("5");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [learning, setLearning] = useState("");
  const [selfTopic, setSelfTopic] = useState("");
  const [dept, setDept] = useState("");
  const [course, setCourse] = useState("");
  const [concentration, setConcentration] = useState("");

  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState([]);
  const [selectedLetter, setSelectedLetter] = useState(null);
  const [quizTopic, setQuizTopic] = useState("");
  const [quizLevel, setQuizLevel] = useState("");

  const resetFields = () => {
    setSubject("");
    setTopic("");
    setLearning("");
    setSelfTopic("");
    setDept("");
    setCourse("");
    setConcentration("");
    setLevel("High School");
    setNumQuestions("5");
  };

  const startQuiz = async () => {
    let builtTopic = "";
    if (level === "University") {
      if (!dept.trim() || !course.trim()) {
        toast.error(
          "Please enter both your Department and Course before generating the quiz.",
        );
        return;
      }
      builtTopic = `${dept.trim()} - ${course.trim()}`;
      if (concentration.trim()) builtTopic += ` (${concentration.trim()})`;
    } else if (level === "Self-Learner") {
      if (!learning.trim() || !selfTopic.trim()) {
        toast.error("Please fill in both fields before generating the quiz.");
        return;
      }
      builtTopic = `${learning.trim()}: ${selfTopic.trim()}`;
    } else {
      if (!subject.trim() || !topic.trim()) {
        toast.error(
          "Please enter both Subject and Topic before generating the quiz.",
        );
        return;
      }
      builtTopic = `${subject.trim()}: ${topic.trim()}`;
    }

    setQuizTopic(builtTopic);
    setQuizLevel(level);
    setStage(STAGE.LOADING);

    try {
      const { data } = await api.post("/generate-quiz", {
        topic: builtTopic,
        level,
        num_questions: numQuestions,
      });
      if (data.error) {
        toast.error(data.error);
        setStage(STAGE.SETUP);
        return;
      }
      setQuestions(data.questions);
      setCurrentIndex(0);
      setUserAnswers([]);
      setSelectedLetter(null);
      setStage(STAGE.QUIZ);
    } catch {
      toast.error("A network error occurred. Please try again.");
      setStage(STAGE.SETUP);
    }
  };

  const selectAnswer = (letter) => {
    if (selectedLetter) return;
    setSelectedLetter(letter);
    const q = questions[currentIndex];
    setUserAnswers((prev) => [
      ...prev,
      {
        question: q.question,
        chosen: letter,
        correct: q.answer,
        options: q.options,
        explanation: q.explanation,
      },
    ]);
  };

  const nextQuestion = async () => {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setSelectedLetter(null);
    } else {
      await showResults();
    }
  };

  const showResults = async (answers = userAnswers) => {
    setStage(STAGE.RESULTS);
    const score = answers.filter((a) => a.chosen === a.correct).length;
    const total = answers.length;
    try {
      await api.post("/save-quiz-result", {
        topic: quizTopic,
        level: quizLevel,
        score,
        total,
      });
    } catch {
      /* non-fatal */
    }
  };

  const retakeQuiz = () => {
    setCurrentIndex(0);
    setUserAnswers([]);
    setSelectedLetter(null);
    setStage(STAGE.QUIZ);
  };

  const newQuiz = () => {
    setQuestions([]);
    setCurrentIndex(0);
    setUserAnswers([]);
    setSelectedLetter(null);
    resetFields();
    setStage(STAGE.SETUP);
  };

  const score = userAnswers.filter((a) => a.chosen === a.correct).length;
  const total = userAnswers.length;
  const percent = total ? Math.round((score / total) * 100) : 0;

  const resultMessage =
    percent >= 80
      ? {
          title: "Excellent work!",
          sub: "You have a strong understanding of this topic.",
        }
      : percent >= 60
        ? {
            title: "Good effort!",
            sub: "Review the questions you missed and try again.",
          }
        : percent >= 40
          ? {
              title: "Keep practicing.",
              sub: "Go through the explanations below and revisit the topic.",
            }
          : {
              title: "Do not give up.",
              sub: "Study the topic more and retake the quiz when ready.",
            };

  const downloadSummary = () => {
    if (userAnswers.length === 0) {
      alert("No quiz results to download yet.");
      return;
    }
    const date = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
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
    doc.text("StudyCompanion - Quiz Summary", margin, 18);
    y = 40;

    doc.setTextColor(55, 65, 81);
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text("Topic: " + quizTopic, margin, y);
    y += 7;
    doc.text("Level: " + quizLevel, margin, y);
    y += 7;
    doc.text("Date: " + date, margin, y);
    y += 7;
    doc.text("Prepared for: " + (user?.full_name || ""), margin, y);
    y += 7;

    doc.setFontSize(13);
    doc.setFont("helvetica", "bold");
    const r = percent >= 80 ? 16 : percent >= 60 ? 245 : 239;
    const g = percent >= 80 ? 185 : percent >= 60 ? 158 : 68;
    const b = percent >= 80 ? 129 : percent >= 60 ? 11 : 68;
    doc.setTextColor(r, g, b);
    doc.text(`Score: ${score}/${total} (${percent}%)`, margin, y);
    y += 12;

    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 8;

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 27, 75);
    doc.text("Question Review", margin, y);
    y += 10;

    userAnswers.forEach((a, i) => {
      checkPage(20);
      const isCorrect = a.chosen === a.correct;
      const correctOption =
        a.options.find((o) => o.charAt(0) === a.correct) || a.correct;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(30, 27, 75);
      wrapText(`${i + 1}. ${a.question}`, usableWidth, 6);
      y += 2;

      checkPage(8);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      if (isCorrect) {
        doc.setTextColor(16, 185, 129);
        doc.text("Correct", margin, y);
      } else {
        doc.setTextColor(239, 68, 68);
        doc.text("Wrong", margin, y);
      }
      y += 6;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(107, 114, 128);
      checkPage(6);
      doc.text(
        `Your answer: ${a.chosen}   |   Correct answer: ${correctOption}`,
        margin,
        y,
      );
      y += 6;

      doc.setTextColor(100, 100, 100);
      wrapText("Explanation: " + a.explanation, usableWidth, 5);
      y += 4;

      checkPage(6);
      doc.setDrawColor(230, 230, 230);
      doc.line(margin, y, pageWidth - margin, y);
      y += 6;
    });

    checkPage(12);
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text("Downloaded from StudyCompanion", margin, y);

    addWatermark(doc);
    doc.save(`StudyCompanion_Quiz_${quizTopic.split(" ").join("_")}.pdf`);
    toast.success("Quiz results downloaded.");
  };

  const q = questions[currentIndex];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">
          AI Quiz Generator
        </h1>
        <p className="mt-1 text-muted-foreground">
          Test your knowledge on any topic. The AI will generate questions at
          your level and score you instantly.
        </p>
      </div>

      {stage === STAGE.SETUP && (
        <Card>
          <CardHeader>
            <CardTitle>Set Up Your Quiz</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <Label htmlFor="levelSelect">Your Level</Label>
              <Select
                id="levelSelect"
                value={level}
                onChange={(e) => setLevel(e.target.value)}>
                <option value="High School">High School</option>
                <option value="University">University</option>
                <option value="Self-Learner">Self-Learner</option>
              </Select>
              <p className="mt-1 text-xs text-muted-foreground">
                This helps the AI set the right difficulty for the questions.
              </p>
            </div>

            {level === "High School" && (
              <div className="space-y-4 animate-fade-in">
                <div>
                  <Label htmlFor="subjectInput">Subject</Label>
                  <Input
                    id="subjectInput"
                    placeholder="e.g. Mathematics, Biology, History, English"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Enter the subject you want to be tested on.
                  </p>
                </div>
                <div>
                  <Label htmlFor="topicInput">Topic</Label>
                  <Input
                    id="topicInput"
                    placeholder="e.g. Algebra, Photosynthesis, World War II, Grammar"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Enter a specific topic within that subject.
                  </p>
                </div>
              </div>
            )}

            {level === "Self-Learner" && (
              <div className="space-y-4 animate-fade-in">
                <div>
                  <Label htmlFor="learningInput">What are you learning?</Label>
                  <Input
                    id="learningInput"
                    placeholder="e.g. Photography, Web Development, Investing, Spanish Language"
                    value={learning}
                    onChange={(e) => setLearning(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Enter the field or skill you are currently studying on your
                    own.
                  </p>
                </div>
                <div>
                  <Label htmlFor="selfTopicInput">Specific Area or Topic</Label>
                  <Input
                    id="selfTopicInput"
                    placeholder="e.g. Aperture and Shutter Speed, CSS Flexbox, Compound Interest"
                    value={selfTopic}
                    onChange={(e) => setSelfTopic(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Narrow it down to what you want to be tested on.
                  </p>
                </div>
              </div>
            )}

            {level === "University" && (
              <div className="space-y-4 animate-fade-in">
                <div>
                  <Label htmlFor="deptInput">Department</Label>
                  <Input
                    id="deptInput"
                    placeholder="e.g. Computer Science, Biochemistry, Law, Economics"
                    value={dept}
                    onChange={(e) => setDept(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Enter your department or faculty.
                  </p>
                </div>
                <div>
                  <Label htmlFor="courseInput">
                    Course Code / Course Title
                  </Label>
                  <Input
                    id="courseInput"
                    placeholder="e.g. MTH112, CSC301, Introduction to Data Structures"
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Enter the course code or full course title.
                  </p>
                </div>
                <div>
                  <Label htmlFor="concentrationInput">
                    Area of Concentration{" "}
                    <span className="font-normal text-muted-foreground">
                      (Optional)
                    </span>
                  </Label>
                  <Input
                    id="concentrationInput"
                    placeholder="e.g. Binary Trees, Organic Reactions, Contract Law"
                    value={concentration}
                    onChange={(e) => setConcentration(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Narrow the quiz to a specific area within the course.
                  </p>
                </div>
              </div>
            )}

            <div>
              <Label htmlFor="numSelect">Number of Questions</Label>
              <Select
                id="numSelect"
                value={numQuestions}
                onChange={(e) => setNumQuestions(e.target.value)}>
                {[5, 10, 15, 20, 25, 30].map((n) => (
                  <option key={n} value={n}>
                    {n} Questions
                  </option>
                ))}
              </Select>
            </div>

            <Button className="w-full" onClick={startQuiz}>
              Generate Quiz
            </Button>
          </CardContent>
        </Card>
      )}

      {stage === STAGE.LOADING && (
        <Card>
          <CardContent className="p-12 text-center">
            <Loader2 className="mx-auto mb-4 h-10 w-10 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">
              Generating your quiz questions. Please wait...
            </p>
          </CardContent>
        </Card>
      )}

      {stage === STAGE.QUIZ && q && (
        <div>
          <Progress
            value={(currentIndex / questions.length) * 100}
            className="mb-1.5"
          />
          <p className="mb-4 text-right text-xs text-muted-foreground">
            Question {currentIndex + 1} of {questions.length}
          </p>
          <Card>
            <CardContent className="p-6">
              <p className="mb-5 text-base font-semibold leading-relaxed">
                {currentIndex + 1}. {q.question}
              </p>
              <div className="space-y-3">
                {q.options.map((opt) => {
                  const letter = opt.charAt(0);
                  const isCorrect = letter === q.answer;
                  const isChosen = letter === selectedLetter;
                  const answered = !!selectedLetter;
                  return (
                    <div
                      key={letter}
                      onClick={() => selectAnswer(letter)}
                      className={cn(
                        "flex cursor-pointer items-center gap-3.5 rounded-xl border-2 border-border px-4 py-3.5 text-sm transition-colors",
                        !answered &&
                          "hover:border-primary hover:bg-primary-light",
                        answered &&
                          isCorrect &&
                          "border-emerald-500 bg-emerald-50 text-emerald-800",
                        answered &&
                          isChosen &&
                          !isCorrect &&
                          "border-rose-500 bg-rose-50 text-rose-800",
                        answered && "cursor-default",
                      )}>
                      <div
                        className={cn(
                          "flex h-7 w-7 flex-none items-center justify-center rounded-full bg-muted text-xs font-bold",
                          answered && isCorrect && "bg-emerald-500 text-white",
                          answered &&
                            isChosen &&
                            !isCorrect &&
                            "bg-rose-500 text-white",
                        )}>
                        {letter}
                      </div>
                      <span>{opt.substring(3)}</span>
                    </div>
                  );
                })}
              </div>

              {selectedLetter && (
                <div className="mt-4 rounded-lg border-l-4 border-primary bg-muted p-3.5 text-sm leading-relaxed animate-fade-in">
                  <strong>
                    {selectedLetter === q.answer ? "Correct!" : "Incorrect."}
                  </strong>{" "}
                  {q.explanation}
                </div>
              )}

              {selectedLetter && (
                <div className="mt-5 flex justify-end">
                  <Button onClick={nextQuestion}>
                    {currentIndex + 1 < questions.length
                      ? "Next Question"
                      : "See Results"}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {stage === STAGE.RESULTS && (
        <Card>
          <CardHeader>
            <CardTitle>Quiz Results</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mb-6 py-4 text-center">
              <div className="mx-auto mb-4 flex h-32 w-32 flex-col items-center justify-center rounded-full border-[6px] border-primary bg-primary-light">
                <span className="font-display text-3xl font-extrabold text-primary">
                  {score}/{total}
                </span>
                <span className="text-xs text-muted-foreground">
                  {percent}%
                </span>
              </div>
              <p className="text-lg font-semibold">{resultMessage.title}</p>
              <p className="text-sm text-muted-foreground">
                {resultMessage.sub}
              </p>
            </div>

            <h4 className="mb-3 font-display text-base font-semibold">
              Question Review
            </h4>
            <div className="space-y-3">
              {userAnswers.map((a, i) => {
                const isCorrect = a.chosen === a.correct;
                const correctText =
                  a.options.find((o) => o.charAt(0) === a.correct) || a.correct;
                return (
                  <div
                    key={i}
                    className={cn(
                      "rounded-lg border-l-4 p-3.5",
                      isCorrect
                        ? "border-emerald-500 bg-emerald-50/70"
                        : "border-rose-500 bg-rose-50/70",
                    )}>
                    <div className="text-sm font-semibold">
                      {i + 1}. {a.question}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      Your answer:{" "}
                      <span className="font-semibold">{a.chosen}</span>{" "}
                      &nbsp;|&nbsp; Correct answer:{" "}
                      <span className="font-semibold">
                        {a.correct}. {correctText.substring(3)}
                      </span>
                    </div>
                    <div className="mt-2 text-xs leading-relaxed text-foreground/80">
                      {a.explanation}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button className="flex-1" onClick={retakeQuiz}>
                Retake Quiz
              </Button>
              <Button className="flex-1" variant="outline" onClick={newQuiz}>
                New Topic
              </Button>
              <Button
                className="flex-1"
                variant="success"
                onClick={downloadSummary}>
                <Download className="h-4 w-4" /> Save Results
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
