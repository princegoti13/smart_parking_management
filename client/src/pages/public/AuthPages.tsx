import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Lock, Mail, User as UserIcon, Phone } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/services/api";
import { Button, Card, ErrorBanner, Input, Label } from "@/components/ui/primitives";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required")
});

const registerSchema = z.object({
  fullName: z.string().min(2, "Full name is required"),
  email: z.string().email("Valid email required"),
  mobileNumber: z.string().min(10, "Valid mobile number required"),
  password: z
    .string()
    .min(8, "Minimum 8 characters")
    .regex(/[A-Z]/, "Must include an uppercase letter")
    .regex(/[0-9]/, "Must include a number")
    .regex(/[^A-Za-z0-9]/, "Must include a special character"),
  flatNumber: z.string().optional(),
  wingOrBuilding: z.string().optional()
});

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting }
  } = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setError("");
    try {
      const user = await login(values.email, values.password);
      if (user.role === "ADMIN") navigate("/admin");
      else if (user.role === "SECURITY_GUARD") navigate("/guard");
      else navigate("/user");
    } catch (err: any) {
      setError(err.response?.data?.message || "Invalid login credentials");
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md p-8">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold">Sign in to ParkSmart AI</h1>
          <p className="text-sm text-slate-500 mt-1">
            Access your Admin, Security Guard, or User portal
          </p>
        </div>

        {error && <div className="mb-4"><ErrorBanner message={error} /></div>}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Label htmlFor="email">Email Address</Label>
            <div className="relative">
              <Mail className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
              <Input id="email" type="email" className="pl-9" placeholder="you@parksmart.local" {...register("email")} />
            </div>
            {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
          </div>

          <div>
            <div className="flex justify-between items-center">
              <Label htmlFor="password">Password</Label>
              <Link to="/forgot-password" className="text-xs text-emerald-600 hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
              <Input id="password" type="password" className="pl-9" placeholder="••••••••" {...register("password")} />
            </div>
            {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>}
          </div>

          <Button type="submit" variant="emerald" className="w-full" loading={isSubmitting}>
            Sign In
          </Button>
        </form>

        {/* Demo Quick-Fill Helper (dev convenience) */}
        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 font-medium mb-2 text-center">
            Demo Credentials Quick-Fill
          </p>
          <div className="grid grid-cols-3 gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setValue("email", "admin@parksmart.local");
                setValue("password", "Admin@ParkSmart2026");
              }}
            >
              Admin
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setValue("email", "guard1@parksmart.local");
                setValue("password", "Guard@ParkSmart2026");
              }}
            >
              Guard
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setValue("email", "user1@parksmart.local");
                setValue("password", "User@ParkSmart2026");
              }}
            >
              User
            </Button>
          </div>
        </div>

        <p className="text-center text-xs text-slate-500 mt-6">
          New resident or driver?{" "}
          <Link to="/register" className="text-emerald-600 font-semibold hover:underline">
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}

export function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<z.infer<typeof registerSchema>>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (values: z.infer<typeof registerSchema>) => {
    setError("");
    try {
      await registerAccount(values);
      navigate("/user");
    } catch (err: any) {
      setError(err.response?.data?.message || "Registration failed");
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <Card className="w-full max-w-lg p-8">
        <h1 className="text-2xl font-bold text-center">Create User Account</h1>
        <p className="text-sm text-slate-500 text-center mt-1 mb-6">
          Register your vehicle, reserve slots, and manage digital parking passes
        </p>

        {error && <div className="mb-4"><ErrorBanner message={error} /></div>}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Label>Full Name</Label>
            <div className="relative">
              <UserIcon className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
              <Input className="pl-9" placeholder="Aarav Mehta" {...register("fullName")} />
            </div>
            {errors.fullName && <p className="text-xs text-red-500 mt-1">{errors.fullName.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Email</Label>
              <Input type="email" placeholder="aarav@example.com" {...register("email")} />
              {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
            </div>
            <div>
              <Label>Mobile Number</Label>
              <div className="relative">
                <Phone className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
                <Input className="pl-9" placeholder="+919876543210" {...register("mobileNumber")} />
              </div>
              {errors.mobileNumber && <p className="text-xs text-red-500 mt-1">{errors.mobileNumber.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Flat / Unit Number (Optional)</Label>
              <Input placeholder="A-402" {...register("flatNumber")} />
            </div>
            <div>
              <Label>Wing / Building (Optional)</Label>
              <Input placeholder="Wing A" {...register("wingOrBuilding")} />
            </div>
          </div>

          <div>
            <Label>Password</Label>
            <Input type="password" placeholder="Min 8 chars, Uppercase, Number, Symbol" {...register("password")} />
            {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>}
          </div>

          <Button type="submit" variant="emerald" className="w-full" loading={isSubmitting}>
            Register Account
          </Button>
        </form>

        <p className="text-center text-xs text-slate-500 mt-5">
          Already registered?{" "}
          <Link to="/login" className="text-emerald-600 font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post("/auth/forgot-password", { email });
      setMessage(res.data.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <Card className="w-full max-w-md p-8">
        <h1 className="text-xl font-bold mb-2">Forgot Password</h1>
        <p className="text-sm text-slate-500 mb-5">
          Enter your registered email to receive password reset instructions.
        </p>
        {message && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-sm">
            {message}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Email</Label>
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Button type="submit" variant="emerald" className="w-full" loading={loading}>
            Send Reset Link
          </Button>
        </form>
      </Card>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.get("token") || "");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, newPassword });
      navigate("/login");
    } catch (err: any) {
      setError(err.response?.data?.message || "Password reset failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <Card className="w-full max-w-md p-8">
        <h1 className="text-xl font-bold mb-4">Reset Password</h1>
        {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Reset Token</Label>
            <Input required value={token} onChange={(e) => setToken(e.target.value)} />
          </div>
          <div>
            <Label>New Password</Label>
            <Input type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <Button type="submit" variant="emerald" className="w-full" loading={loading}>
            Update Password
          </Button>
        </form>
      </Card>
    </div>
  );
}
