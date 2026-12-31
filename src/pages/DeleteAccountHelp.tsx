import { Link } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import { SUPPORT_EMAIL } from '../config/branding';

/** Public page: Google Play links here, so a person can ask without the app. */
export default function DeleteAccountHelp() {
  return (
    <div className="min-h-screen bg-white dark:bg-slate-950">
      <Navbar variant="landing" />
      <main className="mx-auto max-w-2xl space-y-8 px-4 pb-20 pt-28 text-base leading-7 text-slate-700 dark:text-slate-300 sm:px-6">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Delete your FlatLedger account</h1>
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">On this website</h2>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Log in as an admin of your society.</li>
            <li>Open Settings, then Society details.</li>
            <li>Choose Delete account and enter your password.</li>
          </ol>
          <Link to="/settings?section=society" className="btn btn-primary btn-md">Log in and delete</Link>
        </section>
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">In the mobile app</h2>
          <p>Open More, then My account, then Delete account.</p>
        </section>
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Cannot log in?</h2>
          <p>
            Write to <a className="font-medium text-primary hover:underline" href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20account`}>{SUPPORT_EMAIL}</a> from
            the email address of your account. Committee members who are not admins can ask their admin to remove them.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">What is deleted</h2>
          <p>
            After 30 days we delete your society's flats, names, phone numbers, bills, payments, expenses and all its members. Until then, any admin can stop it.
          </p>
          <p>
            We keep only our own invoices and payments for your FlatLedger plan, because tax rules need them. Your name, email and phone number are removed from them.
          </p>
        </section>
      </main>
    </div>
  );
}
