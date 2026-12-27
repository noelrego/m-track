import { Link } from 'react-router-dom';
import { BookOpen, ChevronRight, ReceiptText, ChartColumn } from 'lucide-react';
import { Art, Brand } from '../../shared/components/Visuals';

const guides = [
  {
    title: 'Record an expense',
    icon: ReceiptText,
    tone: 'extra',
    text: 'Tap +, enter an amount and choose a category. Add a note or tags to help find it later. Check the date, then tap Save expense.',
  },
  {
    title: 'Group costs in journals',
    icon: BookOpen,
    tone: 'needs',
    text: 'Create a journal for a trip, visit or event. Choose it when you add expenses. The journal can span several months, and each expense still counts once in its own month.',
  },
  {
    title: 'Read monthly reports',
    icon: ChartColumn,
    tone: 'emis',
    text: 'See this month’s total on Home and compare it with last month. Open Reports to review spending by category or tag and follow changes over time.',
  },
  {
    title: 'Organize with tags',
    icon: ReceiptText,
    tone: 'wants',
    text: 'Use consistent categories for monthly comparisons. Add your own tags for things like UPI, travel or dining. You can search or create tags while entering an expense.',
  },
];
export default function AboutPage() {
  return (
    <main className="about">
      <header className="page-head">
        <Brand />
        <Link className="text-btn" to="/login">
          Sign in <ChevronRight size={17} />
        </Link>
      </header>
      <div className="about-body">
        <div className="welcome-art">
          <Art type="wallet" />
        </div>
        <section>
          <h1>Know where your money goes.</h1>
          <p>Log daily expenses and see how your spending changes each month.</p>
          {guides.map(({ title, text, icon: Icon, tone }) => (
            <details key={title}>
              <summary className="line-row">
                <span className="symbol" data-tone={tone}>
                  <Icon />
                </span>
                <b>{title}</b>
                <ChevronRight size={19} className="ml-auto" />
              </summary>
              <p>{text}</p>
            </details>
          ))}
          <p className="muted">Your spending and reports belong to your account.</p>
        </section>
      </div>
    </main>
  );
}
