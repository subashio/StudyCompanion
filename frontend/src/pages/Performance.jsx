import React, { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import {
  BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid,
  PieChart, Pie, Cell, Legend,
} from "recharts"
import { MessageCircle, CalendarClock, LineChart, ListChecks, Percent } from "lucide-react"
import api from "@/lib/api"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"

const PIE_COLORS = ["#6366f1", "#10b981"]

export default function Performance() {
  const [stats, setStats] = useState(null)
  const [expanded, setExpanded] = useState({})

  useEffect(() => {
    api.get("/performance").then(({ data }) => setStats(data.stats))
  }, [])

  if (!stats) return null

  const chartData = [...stats.recent_sessions].reverse().map((s) => ({ date: s.date?.slice(5), count: s.count }))
  const pieData = [
    { name: "Questions Asked", value: stats.total_questions || 1 },
    { name: "Study Plans Generated", value: stats.total_plans || 1 },
  ]
  const consistency = Math.round((stats.recent_sessions.length / 7) * 100)

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold">Performance Tracker</h1>
        <p className="mt-1 text-muted-foreground">Monitor your study engagement and track your progress over time.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard icon={MessageCircle} value={stats.total_questions} label="Total Questions Asked" />
        <StatCard icon={CalendarClock} value={stats.total_plans} label="Study Plans Generated" />
        <StatCard icon={LineChart} value={stats.recent_sessions.length} label="Active Study Days" />
        <StatCard icon={ListChecks} value={stats.total_quizzes} label="Quizzes Taken" />
        <StatCard icon={Percent} value={`${stats.avg_score}%`} label="Average Quiz Score" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Daily Study Activity (Last 7 Days)</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData.length ? chartData : [{ date: "No data", count: 0 }]}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "hsl(var(--primary-light))" }} />
                <Bar dataKey="count" name="Questions Asked" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Study Engagement Breakdown</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
                  {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Legend verticalAlign="bottom" height={30} wrapperStyle={{ fontSize: 12 }} />
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Performance Summary</CardTitle></CardHeader>
        <CardContent>
          {stats.total_questions === 0 ? (
            <EmptyState text="You have not asked any questions yet. Head to the AI Assistant to get started." to="/chat" cta="Go to AI Assistant" />
          ) : (
            <div className="grid gap-6 sm:grid-cols-3">
              <div>
                <h4 className="mb-2 text-sm font-semibold">Study Consistency</h4>
                <Progress value={consistency} className="mb-2" />
                <p className="text-xs text-muted-foreground">{consistency}% of the last 7 days</p>
              </div>
              <div>
                <h4 className="mb-2 text-sm font-semibold">AI Engagement Level</h4>
                {stats.total_questions >= 20 ? (
                  <>
                    <Badge variant="green">High</Badge>
                    <p className="mt-1.5 text-xs text-muted-foreground">You are actively using the AI assistant. Keep it up.</p>
                  </>
                ) : stats.total_questions >= 10 ? (
                  <>
                    <Badge variant="yellow">Moderate</Badge>
                    <p className="mt-1.5 text-xs text-muted-foreground">Good engagement. Try to ask more questions daily.</p>
                  </>
                ) : (
                  <>
                    <Badge variant="red">Low</Badge>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      You have asked only {stats.total_questions} question(s) so far. Use the AI assistant more regularly.
                    </p>
                  </>
                )}
              </div>
              <div>
                <h4 className="mb-2 text-sm font-semibold">Study Plans Created</h4>
                {stats.total_plans >= 3 ? (
                  <>
                    <Badge variant="green">{stats.total_plans} Plans</Badge>
                    <p className="mt-1.5 text-xs text-muted-foreground">Excellent. You are planning your studies well.</p>
                  </>
                ) : stats.total_plans >= 1 ? (
                  <>
                    <Badge variant="yellow">{stats.total_plans} Plan(s)</Badge>
                    <p className="mt-1.5 text-xs text-muted-foreground">Good start. Generate a new plan each week for best results.</p>
                  </>
                ) : (
                  <>
                    <Badge variant="red">No Plans Yet</Badge>
                    <p className="mt-1.5 text-xs text-muted-foreground">You have not generated a study plan yet. Create one now.</p>
                  </>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {stats.recent_quizzes.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Recent Quiz Results</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {stats.recent_quizzes.map((q, i) => {
                const pct = Math.round((q.score / q.total) * 100)
                return (
                  <div key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
                    <div>
                      <strong className="text-sm">{q.topic}</strong>
                      <span className="ml-2 text-xs text-muted-foreground">{q.level}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={pct >= 80 ? "green" : pct >= 50 ? "yellow" : "red"}>
                        {q.score}/{q.total} ({pct}%)
                      </Badge>
                      <span className="text-xs text-muted-foreground">{q.created_at.slice(0, 10)}</span>
                    </div>
                  </div>
                )
              })}
            </div>
            <Link to="/quiz">
              <Button variant="outline" className="mt-4">Take Another Quiz</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {stats.study_plan_history.length > 0 ? (
        <Card>
          <CardHeader><CardTitle>Study Plan History</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats.study_plan_history.map((plan, i) => {
                const isOpen = expanded[i]
                return (
                  <div key={i} className="rounded-lg border border-border p-3.5">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm">{plan.subjects}</strong>
                      <span className="text-xs text-muted-foreground">{plan.created_at.slice(0, 10)}</span>
                    </div>
                    <p className="mb-2 text-xs font-medium text-primary">{plan.hours_per_day} hrs/day</p>
                    <p className={cn("whitespace-pre-line text-sm text-muted-foreground", !isOpen && "line-clamp-3")}>
                      {plan.plan_content}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-3"
                      onClick={() => setExpanded((e) => ({ ...e, [i]: !e[i] }))}
                    >
                      {isOpen ? "Hide Plan" : "View Full Plan"}
                    </Button>
                  </div>
                )
              })}
            </div>
            <Link to="/study-plan">
              <Button className="mt-4">Generate New Plan</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader><CardTitle>Study Plan History</CardTitle></CardHeader>
          <CardContent>
            <EmptyState text="You have not generated any study plans yet." to="/study-plan" cta="Generate Your First Plan" />
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function StatCard({ icon: Icon, value, label }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-2 p-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-light text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <h2 className="font-display text-xl font-bold leading-none">{value}</h2>
        <p className="text-xs text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  )
}

function EmptyState({ text, to, cta }) {
  return (
    <div className="rounded-lg bg-muted/60 p-6 text-center">
      <p className="mb-3 text-sm text-muted-foreground">{text}</p>
      <Link to={to}><Button>{cta}</Button></Link>
    </div>
  )
}
