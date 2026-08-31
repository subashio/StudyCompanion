import React from "react"
import { Navigate, Outlet } from "react-router-dom"
import { useAuth } from "@/context/AuthContext"
import Navbar from "@/components/Navbar"
import { Loader2 } from "lucide-react"

export default function ProtectedRoute() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="container py-8">
        <Outlet />
      </main>
    </div>
  )
}
