import React from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  MessageCircle,
  CalendarClock,
  LineChart,
  ListChecks,
  Lightbulb,
} from "lucide-react";

const steps = [
  {
    icon: MessageCircle,
    title: "AI Study Assistant",
    text: "Get instant, personalized answers to academic questions. The AI adapts explanations to your learning level and keeps your conversation history for seamless learning.",
  },
  {
    icon: CalendarClock,
    title: "Personalized Study Plans",
    text: "Set your subjects, available days, and study hours. Generate a structured timetable designed around your real schedule and learning goals.",
  },
  {
    icon: LineChart,
    title: "Track Your Progress",
    text: "Monitor your learning activity, including questions, study plans, and quizzes. Track your progress and stay consistent with your goals.",
  },
  {
    icon: ListChecks,
    title: "AI Quiz Generator",
    text: "Create personalized quizzes on any topic. Choose your subject, difficulty, and question count, then test your knowledge with instant scoring.",
  },
  {
    icon: Lightbulb,
    title: "Study Smarter",
    text: "Get better results by asking specific questions. The more context you provide, the more relevant and effective your AI-generated answers will be.",
  },
];

export default function OnboardingModal({ open, onDismiss }) {
  return (
    <Dialog
      className="h-full"
      open={open}
      onOpenChange={(v) => !v && onDismiss()}>
      <DialogContent className=" rounded-md border border-border bg-card p-8 ">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-light">
            <span className="font-display text-2xl text-primary">SM</span>
          </div>
          <h2 className="font-display text-2xl font-semibold">
            Welcome to StudyCompanion!
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Your personal AI-powered study assistant for high school,
            university, and self-learners. Here is how to get the most out of
            it.
          </p>
        </div>

        <div className="space-y-4 ">
          {steps.map((s) => (
            <div
              key={s.title}
              className="flex gap-3 rounded-xl bg-muted/60 p-3">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <s.icon className="h-4.5 w-4.5" />
              </div>
              <div>
                <strong className="block text-sm font-semibold">
                  {s.title}
                </strong>
                <span className="text-[13px] leading-relaxed text-muted-foreground">
                  {s.text}
                </span>
              </div>
            </div>
          ))}
        </div>

        <Button className="mt-6 w-full" onClick={onDismiss}>
          Got it. Let's Start Studying!
        </Button>
      </DialogContent>
    </Dialog>
  );
}
