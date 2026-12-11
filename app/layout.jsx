import { ClerkProvider } from '@clerk/nextjs';
import './globals.css';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Wave LED takeoff', description: 'Trace LED strips on scaled drawings, size drivers and DALI, share projects.' };
export const viewport = { width: 'device-width', initialScale: 1 };
const hasClerk = !!(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body>{hasClerk ? <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up">{children}</ClerkProvider> : children}</body>
    </html>
  );
}
