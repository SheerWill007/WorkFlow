"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn, getProviders } from "next-auth/react";
import { signupSchema, loginSchema } from "@/lib/validations";
import SiteHeader from "@/components/SiteHeader";
import { LogoMark } from "@/components/Logo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { 
  Mail, Lock, Eye, EyeOff, Sparkles, TrendingUp, 
  Shield, Chrome, AlertCircle, Loader2, UserCircle
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    name: "",
    role: "TEAM_MEMBER" // Default role
  });
  const [hasGoogle, setHasGoogle] = useState(false);

  // Only offer Google sign-in when the server has it configured.
  useEffect(() => {
    let cancelled = false;
    getProviders()
      .then((providers) => {
        if (!cancelled) setHasGoogle(Boolean(providers?.google));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setIsLoading(true);

    try {
      // Validate form data with Zod
      const schema = isLogin ? loginSchema : signupSchema;
      const validation = schema.safeParse(formData);

      if (!validation.success) {
        const errors = {};
        const errorMessages = [];
        
        // Zod uses 'issues' not 'errors'
        validation.error.issues.forEach((err) => {
          const field = String(err.path[0] || 'unknown');
          const message = err.message;
          errors[field] = message;
          // Create a user-friendly field name
          const fieldName = field.charAt(0).toUpperCase() + field.slice(1).replace(/([A-Z])/g, ' $1');
          errorMessages.push(`• ${fieldName}: ${message}`);
        });
        
        setFieldErrors(errors);
        
        // Set error with detailed list
        if (errorMessages.length > 0) {
          setError(errorMessages.join('\n'));
        } else {
          setError('Please fix the validation errors below');
        }
        setIsLoading(false);
        return;
      }

      if (isLogin) {
        // Login with credentials
        const result = await signIn("credentials", {
          redirect: false,
          email: formData.email,
          password: formData.password,
        });

        if (result?.error) {
          setError(result.error || "Invalid email or password");
          setIsLoading(false);
        } else if (result?.ok) {
          // Redirect to dashboard on success
          router.push("/dashboard");
          router.refresh();
        } else {
          setError("Login failed. Please try again.");
          setIsLoading(false);
        }
      } else {
        // Sign up
        const response = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: formData.email,
            password: formData.password,
            name: formData.name,
            role: formData.role,
          }),
        });

        if (!response.ok) {
          let errorMessage = "Failed to create account";
          try {
            const data = await response.json();
            errorMessage = data.error || errorMessage;
          } catch (e) {
            // Response is not JSON
            errorMessage = `Server error: ${response.status}`;
          }
          setError(errorMessage);
          setIsLoading(false);
          return;
        }

        const data = await response.json();

        // Auto login after signup
        const result = await signIn("credentials", {
          redirect: false,
          email: formData.email,
          password: formData.password,
        });

        if (result?.error) {
          setError("Account created but login failed. Please try logging in manually.");
          setIsLoading(false);
        } else if (result?.ok) {
          router.push("/dashboard");
          router.refresh();
        } else {
          setError("Account created but login failed. Please try logging in.");
          setIsLoading(false);
        }
      }
    } catch (error) {
      console.error("Auth error:", error);
      setError("An unexpected error occurred. Please check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setError("");
    try {
      // For OAuth, NextAuth will automatically redirect:
      // - New users (no role) -> /auth/role-setup (via pages.newUser)
      // - Existing users (with role) -> /dashboard (default callback)
      await signIn("google", { callbackUrl: "/dashboard" });
    } catch (error) {
      console.error("Google sign in error:", error);
      setError("Failed to sign in with Google");
      setIsLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value
    });
    // Clear field error when user starts typing
    if (fieldErrors[name]) {
      setFieldErrors({
        ...fieldErrors,
        [name]: undefined
      });
    }
  };

  return (
    <main className="relative min-h-screen w-full">
      <SiteHeader />

      <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden px-4 pb-16 pt-28">
        <div aria-hidden="true" className="of-glow pointer-events-none absolute inset-x-0 bottom-0 h-[60%]" />

      <div className="relative z-10 grid w-full max-w-6xl items-center gap-12 md:grid-cols-2">
        {/* Left Side - Branding */}
        <div className="hidden md:block">
          <p className="of-eyebrow mb-5">Project management · Billing</p>
          <h1 className="of-title text-6xl">
            Welcome to
            <br />
            <span className="of-accent">OneFlow.</span>
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-muted-foreground">
            Plan projects, run the task board, log hours and bill customers from one workspace.
          </p>

          <ul className="mt-10 space-y-px overflow-hidden rounded-2xl border border-border bg-border">
            {[
              { icon: TrendingUp, title: "Project analytics", desc: "Revenue, cost and profit per project" },
              { icon: Shield, title: "Approved access", desc: "An admin approves every new account" },
              { icon: Sparkles, title: "Task board", desc: "Drag tasks from New to Done" },
            ].map((feature) => (
              <li key={feature.title} className="flex items-start gap-4 bg-background p-4">
                <feature.icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <div>
                  <p className="text-[14px] font-medium text-foreground">{feature.title}</p>
                  <p className="text-[13px] text-muted-foreground">{feature.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Right Side - Form */}
        <Card className="rounded-2xl border-border bg-card/90 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)] backdrop-blur-xl">
          <CardHeader className="space-y-1 text-center pb-6">
            <div className="flex items-center justify-center gap-2 mb-2">
              <LogoMark className="h-10 w-10" />
            </div>
            <CardTitle className="font-display text-2xl font-medium tracking-tight">
              {isLogin ? "Welcome back" : "Create account"}
            </CardTitle>
            <CardDescription >
              {isLogin 
                ? "Enter your credentials to access your account" 
                : "Sign up to start managing your projects"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
                  <div className="text-sm text-red-600 dark:text-red-400 whitespace-pre-line">
                    {error}
                  </div>
                </div>
              </div>
            )}
            
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Name field - only for signup */}
              {!isLogin && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="name" >Full Name</Label>
                    <Input
                      id="name"
                      name="name"
                      type="text"
                      placeholder="John Doe"
                      value={formData.name}
                      onChange={handleChange}
                      required={!isLogin}
                      className={`${fieldErrors.name ? 'border-red-500' : ''}`}
                    />
                    {fieldErrors.name && (
                      <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.name}</p>
                    )}
                  </div>

                  {/* Role Selection */}
                  <div className="space-y-2">
                    <Label htmlFor="role" >Role</Label>
                    <div className="relative">
                      <UserCircle className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <select
                        id="role"
                        name="role"
                        value={formData.role}
                        onChange={handleChange}
                        required={!isLogin}
                        className={`flex h-10 w-full rounded-md border border-input bg-background pl-10 pr-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${fieldErrors.role ? 'border-red-500' : ''}`}
                      >
                        <option value="TEAM_MEMBER">Team Member</option>
                        <option value="PROJECT_MANAGER">Project Manager</option>
                        <option value="SALES">Sales</option>
                        <option value="FINANCE">Finance</option>
                      </select>
                    </div>
                    {fieldErrors.role && (
                      <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.role}</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Select your role in the organization
                    </p>
                  </div>
                </>
              )}

              {/* Email field */}
              <div className="space-y-2">
                <Label htmlFor="email" >Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="john@example.com"
                    value={formData.email}
                    onChange={handleChange}
                    className={`pl-10 ${fieldErrors.email ? 'border-red-500' : ''}`}
                    required
                  />
                </div>
                {fieldErrors.email && (
                  <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.email}</p>
                )}
              </div>

              {/* Password field */}
              <div className="space-y-2">
                <Label htmlFor="password" >Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={formData.password}
                    onChange={handleChange}
                    className={`pl-10 pr-10 ${fieldErrors.password ? 'border-red-500' : ''}`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.password}</p>
                )}
              </div>

              {/* Confirm Password - only for signup */}
              {!isLogin && (
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword" >Confirm Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="confirmPassword"
                      name="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      className={`pl-10 ${fieldErrors.confirmPassword ? 'border-red-500' : ''}`}
                      required={!isLogin}
                    />
                  </div>
                  {fieldErrors.confirmPassword && (
                    <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.confirmPassword}</p>
                  )}
                </div>
              )}

              {/* Forgot Password - only for login */}
              {isLogin && (
                <div className="flex justify-end">
                  <Link 
                    href="/forgot-password" 
                    className="text-sm text-brand hover:underline underline-offset-4"
                  >
                    Forgot password?
                  </Link>
                </div>
              )}

              {/* Submit Button */}
              <Button 
                type="submit" 
                className="w-full rounded-[10px] font-semibold"
                size="lg"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    {isLogin ? "Signing in..." : "Creating account..."}
                  </>
                ) : (
                  isLogin ? "Sign In" : "Create Account"
                )}
              </Button>

              {/* Google sign-in, shown only when the server has it configured */}
              {hasGoogle && (
                <>
                  <div className="relative my-6">
                    <Separator />
                    <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-xs text-muted-foreground">
                      Or continue with
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full rounded-[10px]"
                      onClick={handleGoogleSignIn}
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Chrome className="w-4 h-4 mr-2" />
                      )}
                      Google
                    </Button>
                  </div>
                </>
              )}

              {/* Toggle Login/Signup */}
              <p className="text-center text-sm text-muted-foreground mt-6">
                {isLogin ? "Don't have an account? " : "Already have an account? "}
                <button
                  type="button"
                  onClick={() => {
                    setIsLogin(!isLogin);
                    setError("");
                    setFieldErrors({});
                    setFormData({
                      email: "",
                      password: "",
                      confirmPassword: "",
                      name: "",
                      role: "TEAM_MEMBER"
                    });
                  }}
                  className="font-medium text-brand hover:underline underline-offset-4"
                  disabled={isLoading}
                >
                  {isLogin ? "Sign up" : "Sign in"}
                </button>
              </p>
            </form>
          </CardContent>
        </Card>
        </div>
      </div>
    </main>
  );
}
