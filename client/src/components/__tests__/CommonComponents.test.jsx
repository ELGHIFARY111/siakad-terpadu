import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { StatusBadge } from '../common/StatusBadge';
import { SLACountdown } from '../common/SLACountdown';
import { QRCard } from '../common/QRCard';
import { FileUploadDropzone } from '../common/FileUploadDropzone';
import { WorkflowStepper } from '../layout/WorkflowStepper';

describe('StatusBadge', () => {
  it('renders semantic variants with accessible text and icon', () => {
    const variants = [
      { variant: 'valid', label: 'Tervalidasi' },
      { variant: 'waiting', label: 'Menunggu SLA' },
      { variant: 'rejected', label: 'Ditolak' },
      { variant: 'info', label: 'Otomasi Sistem' },
      { variant: 'neutral', label: 'Belum Mulai' },
    ];

    const { container } = render(
      <div>
        {variants.map((item) => (
          <StatusBadge key={item.variant} variant={item.variant} label={item.label} />
        ))}
      </div>
    );

    variants.forEach((item) => {
      const textEl = screen.getByText(item.label);
      expect(textEl).toBeInTheDocument();
      const badge = textEl.closest('[data-variant]');
      expect(badge).toHaveAttribute('data-variant', item.variant);
      expect(badge.querySelector('svg')).toBeInTheDocument();
    });

    expect(container.querySelectorAll('svg')).toHaveLength(variants.length);
  });
});

describe('SLACountdown', () => {
  it('displays remaining days, hours, and minutes for active future deadline', () => {
    const future = new Date(Date.now() + (50 * 60 + 25) * 60 * 1000).toISOString();
    render(<SLACountdown deadlineIso={future} label="SLA Dosen Wali" />);

    const timer = screen.getByRole('timer');
    expect(timer).toHaveTextContent('SLA Dosen Wali:');
    expect(timer).toHaveTextContent(/2 hari 2 jam \d+ mnt/);
  });

  it('displays remaining hours and minutes when under 24 hours', () => {
    const futureSoon = new Date(Date.now() + (5 * 60 + 35) * 60 * 1000).toISOString();
    render(<SLACountdown deadlineIso={futureSoon} label="SLA Nilai" />);

    const timer = screen.getByRole('timer');
    expect(timer).toHaveTextContent(/5 jam \d+ mnt/);
  });

  it('displays Melebihi SLA warning when deadline has passed', () => {
    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    render(<SLACountdown deadlineIso={past} label="SLA AND1" />);

    const timer = screen.getByRole('timer');
    expect(timer).toHaveTextContent('Melebihi SLA');
  });

  it('displays inactive fallback when deadlineIso is omitted', () => {
    render(<SLACountdown deadlineIso={null} />);
    expect(screen.getByText('SLA belum aktif')).toBeInTheDocument();
  });
});

describe('QRCard', () => {
  it('renders QRCodeSVG, verification hash, student info, grade recap, and SIAKAD sync badge', () => {
    const { container } = render(
      <QRCard
        qrHash="UTM-IF-SISRI-2026-0159-QR9X"
        qrGeneratedAt="2026-12-02T09:00:00.000Z"
        student={{
          name: 'Mutia Awalul Syifani',
          nim: '240411100159',
          prodi: 'Teknik Informatika',
        }}
        judul="Implementasi Otomasi Skripsi Berbasis BPMN 2.0"
        nilaiAkhirAngka={88.5}
        nilaiAkhirHuruf="A"
        syncedSiakad={true}
        syncedSiakadAt="2026-12-02T09:05:00.000Z"
      />
    );

    expect(screen.getByText('UTM-IF-SISRI-2026-0159-QR9X')).toBeInTheDocument();
    expect(screen.getByText('Mutia Awalul Syifani')).toBeInTheDocument();
    expect(screen.getByText('240411100159')).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('(88.50)')).toBeInTheDocument();
    expect(screen.getByText('Tersinkron SIAKAD')).toBeInTheDocument();

    const qrSvg = container.querySelector('svg[role="img"], svg');
    expect(qrSvg).toBeInTheDocument();
  });

  it('shows waiting badge and placeholder when QR and SIAKAD sync are not ready', () => {
    render(
      <QRCard
        qrHash={null}
        student={{ name: 'Mohammad Elghifary', nim: '240411100108' }}
        syncedSiakad={false}
      />
    );

    expect(screen.getByText('QR Verifikasi belum diterbitkan')).toBeInTheDocument();
    expect(screen.getByText('Menunggu Sinkronisasi SIAKAD')).toBeInTheDocument();
  });
});

describe('WorkflowStepper', () => {
  it('renders all 8 BPMN stages and marks done, active, and pending states accurately', () => {
    const { container } = render(
      <WorkflowStepper currentStage="SEMPRO" stageNumber={5} stageStatus="ACTIVE" />
    );

    expect(screen.getByText('1. Inisiasi & MBKM')).toBeInTheDocument();
    expect(screen.getByText('5. Seminar Proposal')).toBeInTheDocument();
    expect(screen.getByText('8. QR & Nilai Akhir')).toBeInTheDocument();

    const step1 = container.querySelector('[data-stage-key="INITIATION"]');
    const step4 = container.querySelector('[data-stage-key="BAB13_GUIDANCE"]');
    const step5 = container.querySelector('[data-stage-key="SEMPRO"]');
    const step8 = container.querySelector('[data-stage-key="FINAL_GRADING"]');

    expect(step1).toHaveAttribute('data-stage-state', 'done');
    expect(step4).toHaveAttribute('data-stage-state', 'done');
    expect(step5).toHaveAttribute('data-stage-state', 'active');
    expect(step5).toHaveAttribute('aria-current', 'step');
    expect(step8).toHaveAttribute('data-stage-state', 'pending');
  });

  it('renders blocked and rework states and handles stage clicks', () => {
    const onStageClick = vi.fn();
    const { container, rerender } = render(
      <WorkflowStepper
        currentStage="API_VALIDATION"
        stageNumber={2}
        stageStatus="GATEWAY_BLOCKED"
        onStageClick={onStageClick}
      />
    );

    const step2 = container.querySelector('[data-stage-key="API_VALIDATION"]');
    expect(step2).toHaveAttribute('data-stage-state', 'blocked');
    expect(screen.getByText('Terblokir')).toBeInTheDocument();

    fireEvent.click(step2);
    expect(onStageClick).toHaveBeenCalledTimes(1);
    expect(onStageClick.mock.calls[0][0].key).toBe('API_VALIDATION');

    rerender(
      <WorkflowStepper
        currentStage="FORM_APPROVAL"
        stageNumber={3}
        stageStatus="REWORK_REQUIRED"
      />
    );

    const step3 = container.querySelector('[data-stage-key="FORM_APPROVAL"]');
    expect(step3).toHaveAttribute('data-stage-state', 'rework');
    expect(screen.getByText('Perlu Revisi')).toBeInTheDocument();
  });

  it('marks all 8 stages done when currentStage is COMPLETED', () => {
    const { container } = render(
      <WorkflowStepper currentStage="COMPLETED" stageNumber={9} stageStatus="COMPLETED" />
    );

    const stepNodes = container.querySelectorAll('[data-stage-state]');
    expect(stepNodes).toHaveLength(8);
    stepNodes.forEach((node) => {
      expect(node).toHaveAttribute('data-stage-state', 'done');
    });
  });
});

describe('FileUploadDropzone', () => {
  it('validates PDF format and size on FileUploadDropzone', () => {
    const onFileSelect = vi.fn();
    const { container } = render(<FileUploadDropzone onFileSelect={onFileSelect} />);
    const input = container.querySelector('input[type="file"]');

    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [badFile] } });

    expect(screen.getByRole('alert')).toHaveTextContent('Format berkas tidak valid');
    expect(onFileSelect).not.toHaveBeenCalled();

    const pdfFile = new File(['%PDF-1.4'], 'proposal.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [pdfFile] } });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onFileSelect).toHaveBeenCalledWith(pdfFile);
  });
});
