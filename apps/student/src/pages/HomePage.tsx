import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BookCheck,
  CheckCircle2,
  Lock,
  Mail,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useTheme } from '../context/ThemeContext';
import { apiFetch, PLATFORM_NAME } from '../lib/api';
import { useToast } from '../components/Toast';

export function HomePage() {
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const [mobileMenu, setMobileMenu] = useState(false);

  const [contact, setContact] = useState({ name: '', email: '', subject: '', message: '' });
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);

  useEffect(() => {
    document.title = 'GurukulSetu | Seekho. Badho. Safal Bano.';
  }, []);

  const submitContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await apiFetch('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify(contact),
      });
      setSentSuccess(true);
      setContact({ name: '', email: '', subject: '', message: '' });
      showToast('Message sent to GurukulSetu team!', 'success');
    } catch (err: unknown) {
      showToast((err as Error).message || 'Could not send message', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FC] dark:bg-[#0B1120] text-[#10192E] dark:text-slate-100">
      {/* Navbar */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/">
            <BrandLogo subtitle={PLATFORM_NAME} />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#about" className="hover:text-[#3155D9] transition-colors">About</a>
            <a href="#features" className="hover:text-[#3155D9] transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-[#3155D9] transition-colors">How It Works</a>
            <a href="#benefits" className="hover:text-[#3155D9] transition-colors">Benefits</a>
            <a href="#contact" className="hover:text-[#3155D9] transition-colors">Contact</a>
            <Link to="/verify" className="hover:text-[#3155D9] transition-colors">Verify Certificate</Link>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#F5A623]" />}
            </button>
            <Link
              to="/login"
              className="px-4 py-2 rounded-xl text-sm font-semibold text-[#3155D9] dark:text-blue-300 border border-[#3155D9]/30 hover:bg-[#3155D9]/10 transition-colors"
            >
              Login
            </Link>
            <Link
              to="/register"
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#3155D9] hover:bg-[#2543B5] text-white shadow-sm transition-colors"
            >
              Register
            </Link>
          </div>

          <button
            onClick={() => setMobileMenu((v) => !v)}
            className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700"
            aria-label="Toggle menu"
          >
            {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenu && (
          <div className="md:hidden px-4 pb-4 pt-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <a href="#about" onClick={() => setMobileMenu(false)} className="block py-2 text-sm font-medium">About</a>
            <a href="#features" onClick={() => setMobileMenu(false)} className="block py-2 text-sm font-medium">Features</a>
            <a href="#how-it-works" onClick={() => setMobileMenu(false)} className="block py-2 text-sm font-medium">How It Works</a>
            <a href="#benefits" onClick={() => setMobileMenu(false)} className="block py-2 text-sm font-medium">Benefits</a>
            <a href="#contact" onClick={() => setMobileMenu(false)} className="block py-2 text-sm font-medium">Contact</a>
            <Link to="/verify" onClick={() => setMobileMenu(false)} className="block py-2 text-sm font-medium">Verify Certificate</Link>
            <div className="flex gap-2 pt-2">
              <Link to="/login" className="flex-1 text-center py-2.5 rounded-xl border border-[#3155D9] text-[#3155D9] font-semibold text-sm">Login</Link>
              <Link to="/register" className="flex-1 text-center py-2.5 rounded-xl bg-[#3155D9] text-white font-semibold text-sm">Register</Link>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#10192E] via-[#152447] to-[#1E3A8A] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20 lg:py-28 grid lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-[#F5A623]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Private Learning Management System • गुरुकुल सेतु</span>
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold leading-tight tracking-tight">
              Seekho. Badho. <span className="text-[#F5A623]">Safal Bano.</span>
            </h1>
            <p className="text-slate-300 text-base sm:text-lg leading-relaxed max-w-xl">
              GurukulSetu is a focused, private digital gurukul where enrolled learners access curated video lectures, structured notes, real-time progress tracking, and QR-verified completion certificates.
            </p>
            <div className="flex flex-wrap gap-3.5 pt-2">
              <Link
                to="/register"
                className="px-6 py-3.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white font-semibold shadow-lg shadow-blue-950/50 transition-all"
              >
                Create Student Account
              </Link>
              <Link
                to="/login"
                className="px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold border border-white/20 transition-all"
              >
                Student Login
              </Link>
            </div>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <div className="text-xs text-slate-300 uppercase tracking-wider">Dedicated Learning Environment</div>
                <div className="font-display font-bold text-xl mt-0.5">Structured Digital Gurukul</div>
              </div>
              <ShieldCheck className="w-9 h-9 text-[#F5A623]" />
            </div>
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              {[
                { title: 'Invite & Grant Access', desc: 'Courses appear only when assigned to your unique username.' },
                { title: 'One-Device Security', desc: 'Focused single-session login protects your learning identity.' },
                { title: 'Lecture-Level Tracking', desc: 'Resume videos from your exact timestamp across sessions.' },
                { title: 'QR-Verified Certificates', desc: 'Official PDF credentials verifiable by any institution.' },
              ].map((item) => (
                <div key={item.title} className="bg-white/5 rounded-2xl p-4 border border-white/10">
                  <div className="font-semibold text-white">{item.title}</div>
                  <p className="text-slate-300 text-xs mt-1 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 sm:p-12 border border-slate-200 dark:border-slate-800 shadow-sm grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="text-xs font-bold uppercase tracking-widest text-[#3155D9]">About GurukulSetu</span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              A Distraction-Free Bridge Between Mentors and Learners
            </h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Inspired by the discipline of India&apos;s traditional Gurukul system and engineered with modern cloud security, GurukulSetu provides institutions, cohorts, and private academies a controlled, distraction-free learning portal.
            </p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Every learner receives a permanent GurukulSetu username upon registration. Academic administrators manually grant access to assigned batches—ensuring privacy, zero clutter, and structured progress tracking.
            </p>
          </div>
          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            {[
              { label: 'Access Control', value: '100% Private' },
              { label: 'Session Policy', value: '1 Active Device' },
              { label: 'Media Delivery', value: 'Signed URLs' },
              { label: 'Credentials', value: 'QR Verified' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl bg-[#F5F7FC] dark:bg-slate-800 p-5 border border-slate-200/80 dark:border-slate-700"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</div>
                <div className="font-display font-bold text-lg text-[#3155D9] dark:text-blue-400 mt-1">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Platform Features */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 sm:pb-20">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-bold uppercase tracking-widest text-[#3155D9]">Platform Features</span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold mt-2">
            Built for Focused Mastery
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              icon: Video,
              title: 'Smart Video Learning',
              desc: 'Speed control (0.5x to 2x), automatic resume from last watched second, and real-time progress sync.',
            },
            {
              icon: BookCheck,
              title: 'Integrated PDF & Study Notes',
              desc: 'Read study sheets and assignments directly inside the learning workspace with zoom and page navigation.',
            },
            {
              icon: Lock,
              title: 'One-Device Login Security',
              desc: 'Server-validated single active session ensures your account stays secure and protected across platforms.',
            },
            {
              icon: UserCheck,
              title: 'Permanent GurukulSetu Username',
              desc: 'Automatically generated upon registration (e.g., rahul.gurukulsetu) for clean, verified course allocation.',
            },
            {
              icon: Award,
              title: 'Verified PDF Certificates',
              desc: 'Download official completion certificates embedded with tamper-resistant IDs and scannable QR codes.',
            },
            {
              icon: ShieldCheck,
              title: 'Multi-Portal Synchronization',
              desc: 'Your learning progress and certificates stay synchronized across all connected GurukulSetu portals.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="w-11 h-11 rounded-xl bg-[#3155D9]/10 text-[#3155D9] dark:text-blue-400 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg">{feat.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How Learning Works */}
      <section id="how-it-works" className="bg-[#10192E] text-white py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-widest text-[#F5A623]">How Learning Works</span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-2">
              Four Simple Steps to Start Your Journey
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { step: '01', title: 'Register Account', desc: 'Sign up with your name, email, and mobile number and verify your email.' },
              { step: '02', title: 'Get Unique Username', desc: 'Receive your permanent GurukulSetu username automatically.' },
              { step: '03', title: 'Receive Course Access', desc: 'Share your username with your administrator to unlock your assigned batch.' },
              { step: '04', title: 'Learn & Get Certified', desc: 'Complete lectures, track 100% progress, and download your QR-verified certificate.' },
            ].map((s) => (
              <div key={s.step} className="bg-white/5 border border-white/10 rounded-2xl p-6">
                <div className="text-2xl font-display font-extrabold text-[#F5A623]">{s.step}</div>
                <h3 className="font-display font-bold text-lg mt-3">{s.title}</h3>
                <p className="text-sm text-slate-300 mt-2 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section id="benefits" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="grid lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <span className="text-xs font-bold uppercase tracking-widest text-[#3155D9]">Benefits</span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              Why Students & Mentors Trust GurukulSetu
            </h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              No distracting marketplaces, no unsolicited catalogs, and no broken progress states. Every element is designed to support serious academic focus.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              'Zero distractions — view only your assigned curriculum',
              'Structured folder & section hierarchy',
              'Instant public certificate verification via QR scan',
              'Seamless learning on desktop, tablet, and mobile',
              'Automatic timestamp saving for every lecture',
              'Light & dark mode comfort for long study sessions',
            ].map((benefit) => (
              <div
                key={benefit}
                className="flex items-start gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800"
              >
                <CheckCircle2 className="w-5 h-5 text-[#16A36A] shrink-0 mt-0.5" />
                <span className="text-sm font-medium">{benefit}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="max-w-4xl mx-auto px-4 sm:px-6 pb-20">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 sm:p-10 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <BrandLogo variant="icon" size="sm" />
            <div>
              <h2 className="font-display text-2xl font-bold">Contact GurukulSetu</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Questions about enrollment or verification? Send us a message.
              </p>
            </div>
          </div>

          {sentSuccess && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-sm">
              Thank you for contacting GurukulSetu. Our team has received your inquiry.
            </div>
          )}

          <form onSubmit={submitContact} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Your Name</label>
                <input
                  type="text"
                  required
                  value={contact.name}
                  onChange={(e) => setContact({ ...contact, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-[#3155D9]"
                  placeholder="Aarav Verma"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={contact.email}
                  onChange={(e) => setContact({ ...contact, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-[#3155D9]"
                  placeholder="aarav@example.com"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Subject</label>
              <input
                type="text"
                required
                value={contact.subject}
                onChange={(e) => setContact({ ...contact, subject: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-[#3155D9]"
                placeholder="Batch Access Inquiry"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Message</label>
              <textarea
                rows={4}
                required
                minLength={10}
                value={contact.message}
                onChange={(e) => setContact({ ...contact, message: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-[#3155D9]"
                placeholder="Write your message..."
              />
            </div>
            <button
              type="submit"
              disabled={sending}
              className="px-6 py-3 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white font-semibold disabled:opacity-60 transition-colors"
            >
              {sending ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500 dark:text-slate-400">
          <BrandLogo variant="primary" size="sm" subtitle="Seekho. Badho. Safal Bano." />
          <div className="flex items-center gap-4">
            <Link to="/verify" className="hover:text-[#3155D9]">Verify Certificate</Link>
            <Link to="/login" className="hover:text-[#3155D9]">Student Login</Link>
            <Link to="/register" className="hover:text-[#3155D9]">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
