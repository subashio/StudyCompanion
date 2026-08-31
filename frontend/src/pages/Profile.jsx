import React, { useEffect, useState } from "react"
import api from "@/lib/api"
import { useAuth } from "@/context/AuthContext"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert } from "@/components/ui/alert"

export default function Profile() {
  const { user, setUser } = useAuth()
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")

  const [messages, setMessages] = useState({}) // { name: {type, text}, email: {...}, password: {...} }

  useEffect(() => {
    api.get("/profile").then(({ data }) => {
      setFullName(data.user.full_name)
      setEmail(data.user.email)
    })
  }, [])

  const setMsg = (key, type, text) => setMessages((m) => ({ ...m, [key]: { type, text } }))

  const submitName = async (e) => {
    e.preventDefault()
    try {
      const { data } = await api.post("/profile/update-name", { full_name: fullName })
      setUser(data.user)
      setMsg("name", "success", data.success)
    } catch (err) {
      setMsg("name", "error", err?.response?.data?.error || "Something went wrong.")
    }
  }

  const submitEmail = async (e) => {
    e.preventDefault()
    try {
      const { data } = await api.post("/profile/update-email", { email })
      setUser(data.user)
      setMsg("email", "success", data.success)
    } catch (err) {
      setMsg("email", "error", err?.response?.data?.error || "Something went wrong.")
    }
  }

  const submitPassword = async (e) => {
    e.preventDefault()
    try {
      const { data } = await api.post("/profile/update-password", {
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      })
      setMsg("password", "success", data.success)
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("")
    } catch (err) {
      setMsg("password", "error", err?.response?.data?.error || "Something went wrong.")
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">My Profile</h1>
        <p className="mt-1 text-muted-foreground">Manage your account details and keep your information up to date.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Account Information</CardTitle></CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 flex-none items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
              {user?.full_name?.[0]?.toUpperCase()}
            </div>
            <div>
              <strong className="block">{user?.full_name}</strong>
              <span className="block text-sm text-muted-foreground">{user?.email}</span>
              <span className="block text-xs text-muted-foreground">
                Member since {user?.created_at?.slice(0, 10)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Update Name</CardTitle></CardHeader>
        <CardContent>
          {messages.name && <Alert variant={messages.name.type} className="mb-4">{messages.name.text}</Alert>}
          <form onSubmit={submitName} className="space-y-4">
            <div>
              <Label htmlFor="full_name">Full Name</Label>
              <Input id="full_name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <Button type="submit">Save Name</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Update Email Address</CardTitle></CardHeader>
        <CardContent>
          {messages.email && <Alert variant={messages.email.type} className="mb-4">{messages.email.text}</Alert>}
          <form onSubmit={submitEmail} className="space-y-4">
            <div>
              <Label htmlFor="email">Email Address</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <Button type="submit">Save Email</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Change Password</CardTitle></CardHeader>
        <CardContent>
          {messages.password && <Alert variant={messages.password.type} className="mb-4">{messages.password.text}</Alert>}
          <form onSubmit={submitPassword} className="space-y-4">
            <div>
              <Label htmlFor="current_password">Current Password</Label>
              <Input id="current_password" type="password" placeholder="Enter your current password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="new_password">New Password</Label>
              <Input id="new_password" type="password" placeholder="At least 6 characters" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="confirm_password">Confirm New Password</Label>
              <Input id="confirm_password" type="password" placeholder="Repeat new password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </div>
            <Button type="submit">Change Password</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
