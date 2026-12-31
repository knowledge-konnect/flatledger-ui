import { ArrowRight, Check, ChevronDown, X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import DashboardPreview from '../components/landing/DashboardPreview';
import { BillsPicture, ReceiptPicture, ReportPicture } from '../components/landing/ProductPictures';
import Navbar from '../components/layout/Navbar';
import { PricingSection } from '../components/pricing/PricingSection';
import { usePlans } from '../hooks/usePlans';
import { cn } from '../lib/utils';

// The WhatsApp button shows only when a number is set, such as 919876543210.
const supportWhatsApp = import.meta.env.VITE_SUPPORT_WHATSAPP;

const FEATURES = [
  {
    title: 'Make bills for all flats in one click',
    text: 'Set the monthly amount once. Each month, make the bills and see at a glance who has paid, who has paid part, and who has not.',
    points: ['Different amounts for different flats', 'Old dues stay on the flat until they are paid', 'Works with cash, UPI, cheque and bank'],
    picture: <BillsPicture />,
  },
  {
    title: 'Add a payment and send the receipt on WhatsApp',
    text: 'When an owner pays, add it in a few seconds. The dues are corrected at once and the receipt is ready to share.',
    points: ['No more "did you get my payment?"', 'Extra money is kept as advance', 'A wrong entry can be undone'],
    picture: <ReceiptPicture />,
  },
  {
    title: 'Show everyone where the money went',
    text: 'Every rupee that came in and went out is in one place, so the annual meeting is easy.',
    points: ['Expenses by category, month by month', 'Cash book with the balance after each entry', 'Download to Excel for the committee or auditor'],
    picture: <ReportPicture />,
  },
];

const STEPS = [
  { title: 'Add your flats', text: 'Type them in, or import them from Excel.' },
  { title: 'Enter the balance and old dues', text: 'Start from where your register is today.' },
  { title: 'Make the first bills', text: 'All flats are billed together. Then add payments as they come.' },
];

const BEFORE = ['Accounts on one person\'s laptop', 'Notebooks, Excel files and WhatsApp chats', 'A new committee starts from zero'];
const AFTER = ['Accounts stay with the society', 'Everything in one place, with full history', 'A new committee just gets a login'];

const LandingPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { trialText, isLaunchOffer } = usePlans();

  // A shared link such as flatledger.in/#pricing opens at that part.
  useEffect(() => {
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  const faqs = [
    { q: 'Do flat owners pay through FlatLedger?', a: "No. They pay your society the way they do now, by UPI, cash or bank. You add the payment here, and everyone's dues stay correct." },
    { q: 'Do flat owners need to install anything?', a: 'No. Only the committee members you add log in. Owners get their receipts from you on WhatsApp.' },
    { q: 'Is it free to try?', a: `Yes. You can use everything free for ${trialText}. No credit card is needed.` },
    { q: 'Can we move from Excel?', a: 'Yes. Import your flats from Excel, then enter the society balance and any old dues.' },
    { q: 'What happens when the committee changes?', a: 'Add the new members and remove the old ones. All the records stay as they are.' },
    { q: 'Is our data safe?', a: 'Only the people you add can log in to your society, and you can download your records to Excel at any time.' },
  ];

  return (
    <div className="min-h-screen bg-white pb-20 text-slate-700 dark:bg-[#021B16] dark:text-slate-300 md:pb-0">
      {isLaunchOffer && (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-950">
          Launch offer: first 50 societies get {trialText} free. <a href="#pricing" className="underline underline-offset-2">See prices</a>
        </div>
      )}
      <Navbar variant="landing" />

      <main>
        {/* Hero: same dark green as the app's side menu */}
        <section className="overflow-x-clip bg-[#022C22] px-4 pt-14 text-center sm:px-6 md:pt-20">
          <h1 className="mx-auto max-w-4xl text-balance text-4xl font-bold leading-[1.1] tracking-tight text-white sm:text-5xl md:text-6xl">
            Stop managing society maintenance in Excel
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-balance text-lg text-emerald-100 md:text-xl">
            Bills, payments, expenses and old dues in one simple place. Made for small apartment societies in India.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/signup" className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-white px-7 font-semibold text-emerald-900 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400">
              Start free for {trialText} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a href="#features" className="inline-flex h-12 items-center justify-center rounded-lg border border-emerald-600 px-7 font-semibold text-white hover:bg-emerald-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400">
              See how it works
            </a>
          </div>
          <p className="mt-4 text-sm text-emerald-200">No credit card needed. Cancel any time.</p>
          <div className="relative mx-auto mt-10 max-w-6xl md:mt-14">
            <div className="absolute -inset-x-4 bottom-0 h-1/3 bg-white dark:bg-[#021B16] sm:-inset-x-6 xl:inset-x-[-50vw]" aria-hidden="true" />
            <div className="relative"><DashboardPreview /></div>
          </div>
          <p className="-mx-4 bg-white pt-3 text-sm text-slate-600 dark:bg-[#021B16] dark:text-slate-400 sm:-mx-6">The real dashboard, shown with sample numbers</p>
        </section>

        <section id="features" className="scroll-mt-16 px-4 py-14 sm:px-6 md:py-20">
          <div className="mx-auto max-w-6xl space-y-16 md:space-y-24">
            {FEATURES.map((f, i) => (
              <div key={f.title} className="grid items-center gap-8 md:grid-cols-2 md:gap-16">
                <div className={cn('min-w-0', i % 2 === 1 && 'md:order-2')}>
                  <h2 className="text-balance text-2xl font-bold tracking-tight text-slate-900 dark:text-white md:text-4xl">{f.title}</h2>
                  <p className="mt-4 text-lg">{f.text}</p>
                  <ul className="mt-6 space-y-3">
                    {f.points.map((p) => <li key={p} className="flex gap-3"><Check className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />{p}</li>)}
                  </ul>
                </div>
                <div className="min-w-0 rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-950/40 sm:p-8">{f.picture}</div>
              </div>
            ))}
          </div>
        </section>

        <Section title="Start in one afternoon" text="No training and no accountant needed." tinted>
          <ol className="grid gap-6 md:grid-cols-3 md:gap-10">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4 border-t-2 border-emerald-700 pt-5 dark:border-emerald-500">
                <span className="text-3xl font-bold leading-none tabular-nums text-emerald-700 dark:text-emerald-400">{i + 1}</span>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{s.title}</h3>
                  <p className="mt-1">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Section>

        <Section title="The accounts belong to the society, not to one laptop" text="Secretaries and treasurers change. The records should not.">
          <div className="mx-auto grid max-w-4xl overflow-hidden rounded-2xl border border-slate-200 dark:border-emerald-900 md:grid-cols-2">
            <Comparison title="Today" items={BEFORE} />
            <Comparison title="With FlatLedger" items={AFTER} good />
          </div>
        </Section>

        <Section id="pricing" title="Simple prices for small societies" text="One price for the whole society. Flat owners pay nothing." tinted>
          <PricingSection showUsualPrices onChoosePlan={(planId) => navigate(planId ? `/signup?plan=${planId}` : '/signup')} />
        </Section>

        <Section id="faq" title="Common questions">
          <div className="mx-auto max-w-3xl divide-y divide-slate-200 border-y border-slate-200 dark:divide-emerald-900 dark:border-emerald-900">
            {faqs.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-medium text-slate-900 hover:text-emerald-800 dark:text-white dark:hover:text-emerald-300 [&::-webkit-details-marker]:hidden">
                  {f.q}<ChevronDown className="h-5 w-5 flex-shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pb-5 pr-8">{f.a}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 text-center">Have another question? <Link to="/contact" className="font-medium text-primary hover:underline">Contact us</Link></p>
        </Section>

        <section className="bg-[#022C22] px-4 py-14 text-center sm:px-6 md:py-20">
          <h2 className="mx-auto max-w-2xl text-balance text-3xl font-bold tracking-tight text-white md:text-4xl">Get your Sunday evenings back</h2>
          <p className="mt-3 text-lg text-emerald-100">Let this month's maintenance be the last one in Excel.</p>
          <Link to="/signup" className="mt-7 inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-white px-7 font-semibold text-emerald-900 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400">
            Start free for {trialText} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      </main>

      <footer className="bg-[#011F18] px-4 py-8 text-sm text-emerald-100 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 md:flex-row">
          <p className="text-center text-emerald-100">© {new Date().getFullYear()} FlatLedger. Made in India for apartment societies.</p>
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2" aria-label="Footer">
            <Link to="/contact" className="hover:underline">Contact</Link>
            <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
            <Link to="/terms" className="hover:underline">Terms</Link>
            <a href="mailto:support@flatledger.in" className="hover:underline">support@flatledger.in</a>
          </nav>
        </div>
      </footer>

      {/* Always in reach on a phone */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-emerald-900 dark:bg-[#021B16] md:hidden">
        <Link to="/signup" className="btn btn-primary h-12 w-full text-base">Start free for {trialText}</Link>
      </div>

      {/* -- WHATSAPP SUPPORT BUTTON ----------------------------------------- */}
      {supportWhatsApp && (
      <a
        href={`https://wa.me/${supportWhatsApp}?text=Hi%2C%20I%20have%20a%20question%20about%20FlatLedger`}
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-20 left-4 z-50 md:bottom-5 md:left-auto md:right-5 w-14 h-14 bg-[#25D366] hover:bg-[#1ebe5d] text-white rounded-full shadow-2xl flex items-center justify-center transition-all duration-300 hover:-translate-y-1 hover:shadow-green-400/40"
        aria-label={t('landing.whatsappLabel')}
        title={t('landing.whatsappLabel')}
      >
        <svg viewBox="0 0 24 24" className="w-7 h-7 fill-current" aria-hidden="true">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.521.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
        </svg>
      </a>
      )}
    </div>
  );
};

function Section({ id, title, text, tinted, children }: { id?: string; title: string; text?: string; tinted?: boolean; children: ReactNode }) {
  return (
    <section id={id} className={cn('scroll-mt-16 px-4 py-14 sm:px-6 md:py-20', tinted && 'bg-emerald-50 dark:bg-[#05241E]')}>
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <h2 className="text-balance text-2xl font-bold tracking-tight text-slate-900 dark:text-white md:text-4xl">{title}</h2>
          {text && <p className="mt-3 text-lg">{text}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

function Comparison({ title, items, good }: { title: string; items: string[]; good?: boolean }) {
  const Icon = good ? Check : X;
  return (
    <div className={cn('p-6 sm:p-8', good ? 'bg-emerald-800 text-white' : 'bg-slate-50 dark:bg-[#0B2A24]')}>
      <h3 className={cn('text-lg font-semibold', good ? 'text-white' : 'text-slate-900 dark:text-white')}>{title}</h3>
      <ul className="mt-4 space-y-3">
        {items.map((item) => <li key={item} className="flex gap-3"><Icon className={cn('mt-0.5 h-5 w-5 flex-shrink-0', good ? 'text-emerald-200' : 'text-red-700 dark:text-red-400')} aria-hidden="true" />{item}</li>)}
      </ul>
    </div>
  );
}

export default LandingPage;
