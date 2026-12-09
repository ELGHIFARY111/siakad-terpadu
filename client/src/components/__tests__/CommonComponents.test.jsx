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
  it('renders all 6 simplified stages and marks done, active, and pending states accurately', () => {
    const { container } = render(
      <WorkflowStepper currentStage="SEMPRO" stageStatus="ACTIVE" />
    );

    expect(screen.getByText('1. Pengajuan Skripsi')).toBeInTheDocument();
    expect(screen.getByText('3. Seminar Proposal')).toBeInTheDocument();
    expect(screen.getByText('6. Dokumen & Nilai')).toBeInTheDocument();

    const step1 = container.querySelector('[data-stage-key="FORM_APPROVAL"]');
    const step2 = container.querySelector('[data-stage-key="BAB13_GUIDANCE"]');
    const step3 = container.querySelector('[data-stage-key="SEMPRO"]');
    const step6 = container.querySelector('[data-stage-key="FINAL_GRADING"]');

    expect(step1).toHaveAttribute('data-stage-state', 'done');
    expect(step2).toHaveAttribute('data-stage-state', 'done');
    expect(step3).toHaveAttribute('data-stage-state', 'active');
    expect(step3).toHaveAttribute('aria-current', 'step');
    expect(step6).toHaveAttribute('data-stage-state', 'pending');
  });

  it('renders blocked and rework states and handles stage clicks', () => {
    const onStageClick = vi.fn();
    const { container, rerender } = render(
      <WorkflowStepper
        currentStage="INITIATION"
        stageStatus="GATEWAY_BLOCKED"
        onStageClick={onStageClick}
      />
    );

    const step1 = container.querySelector('[data-stage-key="INITIATION"]');
    expect(step1).toHaveAttribute('data-stage-state', 'blocked');
    expect(screen.getByText('Terkendala')).toBeInTheDocument();

    fireEvent.click(step1);
    expect(onStageClick).toHaveBeenCalledTimes(1);
    expect(onStageClick.mock.calls[0][0].route).toBe('/mahasiswa/pengajuan');

    rerender(
      <WorkflowStepper
        currentStage="FORM_APPROVAL"
        stageStatus="REWORK_REQUIRED"
      />
    );

    const stepForm = container.querySelector('[data-stage-key="FORM_APPROVAL"]');
    expect(stepForm).toHaveAttribute('data-stage-state', 'rework');
    expect(screen.getByText('Perbaikan')).toBeInTheDocument();
  });

  it('marks all 6 stages done when currentStage is COMPLETED', () => {
    const { container } = render(
      <WorkflowStepper currentStage="COMPLETED" stageStatus="COMPLETED" />
    );

    const stepNodes = container.querySelectorAll('[data-stage-state]');
    expect(stepNodes).toHaveLength(6);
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
