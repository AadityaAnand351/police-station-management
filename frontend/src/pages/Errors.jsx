import { usePageMeta } from '../components/layout/PageMeta';
import { Button, Panel } from '../components/ui';

function Message({ title, text }) {
  return (
    <Panel>
      <div className="py-10 text-center">
        <h2 className="text-[18px]">{title}</h2>
        <p className="mt-2 max-w-xl mx-auto text-ink-2">{text}</p>
        <Button to="/" className="mt-6">Return to dashboard</Button>
      </div>
    </Panel>
  );
}

export function NotFound() {
  usePageMeta('Not found', [{ label: 'Not found' }]);
  return <Message title="Page or record not found" text="The page does not exist, or the record is outside your jurisdiction." />;
}

export function Forbidden() {
  usePageMeta('Access restricted', [{ label: 'Access restricted' }]);
  return <Message title="Access restricted" text="This section is not available for your role. Access is granted according to your designation and jurisdiction." />;
}
