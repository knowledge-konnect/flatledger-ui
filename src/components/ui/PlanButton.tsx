import { Link, useNavigate, type LinkProps } from 'react-router-dom';
import { useCurrentSubscription } from '../../hooks/useCurrentSubscription';
import Button, { type ButtonProps } from './Button';

const CHOOSE_PLAN = '/subscription/manage';

/** A button that adds or changes something. After the plan has ended it opens the Subscription page. */
export function PlanButton({ onClick, ...props }: ButtonProps) {
  const { planEnded } = useCurrentSubscription();
  const navigate = useNavigate();
  return <Button {...props} type={planEnded ? 'button' : props.type} onClick={planEnded ? () => navigate(CHOOSE_PLAN) : onClick} />;
}

/** The same for a link to a page where something is added. */
export function PlanLink({ to, ...props }: LinkProps) {
  const { planEnded } = useCurrentSubscription();
  return <Link {...props} to={planEnded ? CHOOSE_PLAN : to} />;
}
