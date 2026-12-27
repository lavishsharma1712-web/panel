import { Link, type LinkProps } from '@tanstack/react-router';

const steps: { title: string; description: string; to: LinkProps['to']; action: string }[] = [
    {
        title: 'Create a location',
        description: 'Group your machines by region or data center.',
        to: '/panel/locations',
        action: 'Open Locations',
    },
    {
        title: 'Add a Wings node',
        description: 'Enter the node connection details and resource limits.',
        to: '/panel/nodes/new',
        action: 'Create a node',
    },
    {
        title: 'Connect Wings and add allocations',
        description: 'Configure the daemon, then assign an IP address and port.',
        to: '/panel/nodes',
        action: 'Open Nodes',
    },
];

/** Quick-start checklist shown on the admin overview. */
export default function AdminSetupChecklist() {
    return (
        <section aria-labelledby='panel-setup-title' className='mb-6 rounded-sm border border-border bg-card p-5'>
            <div className='flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between'>
                <div>
                    <h2 id='panel-setup-title' className='text-foreground font-medium'>
                        Get your panel ready
                    </h2>
                    <p className='text-muted-foreground mt-1 text-sm'>
                        Follow these steps to prepare your first game server.
                    </p>
                </div>
                <span className='text-muted-foreground text-xs'>3 steps</span>
            </div>
            <ol className='mt-4 grid grid-cols-1 gap-3 md:grid-cols-3'>
                {steps.map((step, index) => (
                    <li key={step.title} className='flex gap-3 rounded-sm border border-border p-4'>
                        <span
                            aria-hidden='true'
                            className='flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/10 text-xs font-semibold text-accent'
                        >
                            {index + 1}
                        </span>
                        <div>
                            <h3 className='text-foreground text-sm font-medium'>{step.title}</h3>
                            <p className='text-muted-foreground mt-1 text-sm'>{step.description}</p>
                            <Link
                                to={step.to}
                                className='mt-2 inline-block text-sm font-medium underline underline-offset-2 hover:text-accent'
                            >
                                {step.action}
                            </Link>
                        </div>
                    </li>
                ))}
            </ol>
        </section>
    );
}
