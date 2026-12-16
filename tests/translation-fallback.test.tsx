/** Fallback language select in the email AI translation panel. */
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/projects/api', () => ({ emailApi: { translate: vi.fn() } }));
import EmailTranslationPanel from '@/components/dashboard/EmailTranslationPanel';

const fr = { subject: 'Bonjour', html: '<p>Bonjour</p>' };

describe('email fallback language', () => {
  it('offers English when German is the source and hides only the source language', () => {
    render(<EmailTranslationPanel mode="simple" onNotice={() => undefined} sourceLanguage="de" initialTranslations={{ de: { subject: 'Hallo', html: '<p>Hallo</p>' } }} fallbackLanguage="de" onFallbackChange={() => undefined} />);
    expect(screen.getByRole('checkbox', { name: /English/ })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /German/ })).not.toBeInTheDocument();
  });

  it('leaves the per-email fallback unset and offers only languages that have a version', async () => {
    const onFallbackChange = vi.fn();
    render(<EmailTranslationPanel mode="simple" onNotice={() => undefined} sourceLanguage="en" initialTranslations={{ en: { subject: 'Hi', html: '<p>Hi</p>' }, fr }} fallbackLanguage={null} onFallbackChange={onFallbackChange} />);
    fireEvent.mouseDown(screen.getByLabelText('Fallback language'));
    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['Use project default or randomly select an available language', 'English', 'French']);
    expect(onFallbackChange).not.toHaveBeenCalled();
    expect(screen.getByText(/the project default is used/)).toBeInTheDocument();
  });

  it('ticked languages show up right away, disabled until translated', async () => {
    render(<EmailTranslationPanel mode="simple" onNotice={() => undefined} sourceLanguage="en" initialTranslations={{ fr }} fallbackLanguage="en" onFallbackChange={() => undefined} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /Arabic/ }));
    fireEvent.mouseDown(screen.getByLabelText('Fallback language'));
    const arabic = within(screen.getByRole('listbox')).getByRole('option', { name: 'Arabic (translate first)' });
    expect(arabic).toHaveAttribute('aria-disabled', 'true');
    expect(within(screen.getByRole('listbox')).getByRole('option', { name: 'French' })).not.toHaveAttribute('aria-disabled');
  });

  it('a fallback whose version is gone resets to project policy', async () => {
    const onFallbackChange = vi.fn();
    render(<EmailTranslationPanel mode="simple" onNotice={() => undefined} sourceLanguage="en" initialTranslations={{ fr }} fallbackLanguage="de" onFallbackChange={onFallbackChange} />);
    await waitFor(() => expect(onFallbackChange).toHaveBeenCalledWith(null));
  });
});
