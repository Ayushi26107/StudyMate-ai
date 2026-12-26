import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '../contexts/ThemeContext';
import { ToastProvider } from '../contexts/ToastContext';
import { AuthProvider } from '../contexts/AuthContext';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>{ui}</BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

describe('StudyMate AI Frontend Components', () => {
  it('renders LandingPage with key features and CTA', () => {
    renderWithProviders(<LandingPage />);
    expect(screen.getAllByText(/StudyMate AI/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Intelligent AI Tutor/i)).toBeInTheDocument();
    expect(screen.getByText(/Chat With PDF \(RAG\)/i)).toBeInTheDocument();
  });

  it('renders LoginPage form inputs and submit button', () => {
    renderWithProviders(<LoginPage />);
    expect(screen.getByText(/Sign in to StudyMate AI/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/student@university.edu/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
  });
});
