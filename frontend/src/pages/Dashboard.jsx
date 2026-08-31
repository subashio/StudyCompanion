import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  MessageCircle,
  CalendarClock,
  LineChart,
  HelpCircle,
  ListChecks,
} from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import OnboardingModal from "@/components/OnboardingModal";

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/dashboard").then(({ data }) => {
      setStats(data.stats);
      setShowOnboarding(data.show_onboarding);
      setLoading(false);
    });
  }, []);

  const dismissOnboarding = async () => {
    setShowOnboarding(false);
    await api.post("/dismiss-onboarding");
  };

  const firstName = user?.full_name?.split(" ")[0] || "";

  const chartData = stats
    ? [...stats.recent_sessions]
        .reverse()
        .map((s) => ({ date: s.date?.slice(5), count: s.count }))
    : [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold">
          Welcome back,
          <span className="text-primary capitalize"> {firstName}</span>
        </h1>
        <p className="mt-1 text-muted-foreground">
          Here is a summary of your study activity on StudyCompanion.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={MessageCircle}
          value={stats?.total_questions ?? "—"}
          label="Questions Asked"
        />
        <StatCard
          icon={CalendarClock}
          value={stats?.total_plans ?? "—"}
          label="Study Plans Generated"
        />
        <StatCard
          icon={LineChart}
          value={stats?.recent_sessions.length ?? "—"}
          label="Active Study Days"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Study Activity (Last 7 Days)</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {!loading && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={
                    chartData.length
                      ? chartData
                      : [{ date: "No data", count: 0 }]
                  }>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="hsl(var(--border))"
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip cursor={{ fill: "hsl(var(--primary-light))" }} />
                  <Bar
                    dataKey="count"
                    name="Questions Asked"
                    fill="#1649E6"
                    radius={[6, 6, 0, 0]}
                  />
                  subashotherp11@gmail.com
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <QuickAction
              to="/chat"
              icon={MessageCircle}
              title="Ask AI Assistant"
              desc="Get answers to your academic questions"
            />
            <QuickAction
              to="/study-plan"
              icon={CalendarClock}
              title="Generate Study Plan"
              desc="Create a personalised weekly schedule"
            />
            <QuickAction
              to="/performance"
              icon={ListChecks}
              title="View Performance"
              desc="Track your study progress over time"
            />
          </CardContent>
        </Card>
      </div>

      <OnboardingModal open={showOnboarding} onDismiss={dismissOnboarding} />
    </div>
  );
}

function StatCard({ icon: Icon, value, label }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <div className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-primary-light text-primary">
          <Icon className="h-6 w-6" />
        </div>
        <div>
          <h2 className="font-display text-2xl font-bold leading-none">
            {value}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function QuickAction({ to, icon: Icon, title, desc }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-xl border border-border p-3.5 transition-colors hover:border-primary hover:bg-primary-light">
      <div className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <strong className="block text-sm font-semibold">{title}</strong>
        <p className="text-xs text-muted-foreground">{desc}</p>
      </div>
    </Link>
  );
}
