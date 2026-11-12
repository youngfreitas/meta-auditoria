import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  RefreshCw,
  Printer,
  Sparkles,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Competencia, User } from '../types';
import { api } from '../services/api';

interface ImportExportViewProps {
  competencia: Competencia;
  currentUser: User | null;
  onRefreshQuadro: () => void;
}

export const ImportExportView: React.FC<ImportExportViewProps> = ({
  competencia,
  currentUser,
  onRefreshQuadro,
}) => {
  const [importFile, setImportFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<any[]>([]);
  const [validationIssues, setValidationIssues] = useState<string[]>([]);
  const [importing, setImporting] = useState<boolean>(false);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  // File upload and parse handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFile(file);
    setImportSuccess(null);
    setValidationIssues([]);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws);

        if (!data || data.length === 0) {
          setValidationIssues(['O arquivo selecionado está vazio ou sem linhas de dados.']);
          setPreviewRows([]);
          return;
        }

        // Validate structure
        const issues: string[] = [];
        const validatedRows = (data as any[]).map((row, idx) => {
          const profNome = row['Nome do Profissional'] || row['Profissional'] || row['nome'];
          const unidadeNome = row['Nome da Unidade'] || row['Unidade'] || row['unidade'];
          const atividade = row['Atividade'] || row['descricao_atividade'];

          if (!profNome) issues.push(`Linha ${idx + 2}: Nome do profissional não informado.`);
          if (!atividade) issues.push(`Linha ${idx + 2}: Descrição da atividade não informada.`);

          return {
            linha: idx + 2,
            profissional: profNome || 'NÃO INFORMADO',
            unidade: unidadeNome || 'NÃO INFORMADA',
            atividade: atividade || 'NÃO INFORMADA',
            populacaoAcs: row['População Vinculada (ACS)'] ?? null,
            prodS1: row['Produção S1'] ?? row['S1'] ?? null,
            prodS2: row['Produção S2'] ?? row['S2'] ?? null,
            prodS3: row['Produção S3'] ?? row['S3'] ?? null,
            prodS4: row['Produção S4'] ?? row['S4'] ?? null,
            valido: Boolean(profNome && atividade),
          };
        });

        setValidationIssues(issues);
        setPreviewRows(validatedRows);
      } catch (err) {
        setValidationIssues(['Erro ao interpretar arquivo Excel/CSV. Verifique o formato.']);
      }
    };
    reader.readAsBinaryString(file);
  };

  // Confirm import into database
  const handleConfirmImport = async () => {
    if (previewRows.length === 0 || validationIssues.length > 5) return;
    try {
      setImporting(true);

      // Load existing quadro to map vinculo_metas
      const quadro = await api.getQuadro(competencia.id);
      const updates: { vinculo_meta_id: string; semana: number; quantidade: number | null }[] = [];
      let matchedCount = 0;

      for (const row of previewRows) {
        if (!row.valido) continue;

        // Find matching professional and activity
        for (const unit of quadro.unidades) {
          for (const cargo of unit.cargos) {
            for (const prof of cargo.profissionais) {
              const nameMatch = prof.nome_completo.toLowerCase().includes(row.profissional.toLowerCase()) ||
                row.profissional.toLowerCase().includes(prof.nome_completo.toLowerCase());

              if (nameMatch) {
                // If ACS and population informed, save population
                if (prof.is_acs && row.populacaoAcs !== null && row.populacaoAcs !== '') {
                  const popVal = parseInt(row.populacaoAcs, 10);
                  if (!isNaN(popVal)) {
                    await api.saveAcsPopulacao(prof.vinculo_id, competencia.id, popVal, {
                      id: currentUser?.id || 'usr-admin',
                      nome: currentUser?.nome || 'Usuário',
                    });
                  }
                }

                // Match activity
                const targetAtv = prof.atividades.find(
                  (a) => a.descricao_atividade.toLowerCase().includes(row.atividade.toLowerCase()) ||
                    row.atividade.toLowerCase().includes(a.descricao_atividade.toLowerCase())
                );

                if (targetAtv) {
                  matchedCount++;
                  const weeks = [
                    { s: 1, v: row.prodS1 },
                    { s: 2, v: row.prodS2 },
                    { s: 3, v: row.prodS3 },
                    { s: 4, v: row.prodS4 },
                  ];
                  for (const w of weeks) {
                    if (w.v !== null && w.v !== undefined && w.v !== '') {
                      const num = parseInt(w.v, 10);
                      if (!isNaN(num)) {
                        updates.push({ vinculo_meta_id: targetAtv.id, semana: w.s, quantidade: num });
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }

      if (updates.length > 0) {
        await api.saveProducaoBatch(competencia.id, updates, {
          id: currentUser?.id || 'usr-admin',
          nome: currentUser?.nome || 'Importação XLSX',
        });
      }

      setImportSuccess(
        `Importação concluída com sucesso! ${matchedCount} atividades vinculadas e ${updates.length} valores semanais gravados idempotentemente.`
      );
      setPreviewRows([]);
      setImportFile(null);
      onRefreshQuadro();
    } catch (err: any) {
      alert(err.message || 'Erro durante importação');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-surface rounded-lg p-5 border border-line shadow-sm space-y-2">
        <h2 className="text-lg font-bold text-ink flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-accent-ink" />
          <span>Central de Importação e Exportação de Dados</span>
        </h2>
        <p className="text-xs text-ink-muted">
          Troca de dados com planilhas Excel (XLSX/CSV), prévia de consistência com validação linha a linha e exportação oficial para conferência.
        </p>
      </div>

      {/* Grid: Download Template & Export Full Month */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Export Full XLSX */}
        <div className="bg-surface p-5 rounded-lg border border-line shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-success-soft text-success flex items-center justify-center">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink">
                Exportar Relatório Geral XLSX
              </h3>
              <p className="text-xs text-ink-muted">
                Competência ativa: {competencia.nome}
              </p>
            </div>
          </div>
          <p className="text-xs text-ink-muted">
            Exporta a planilha completa contendo todas as unidades, equipes, profissionais, metas redistribuídas e produção das semanas 1 a 4.
          </p>
          <div className="pt-2">
            <a
              href={`/api/export/xlsx?competencia_id=${competencia.id}`}
              download
              className="inline-flex items-center gap-2 px-4 py-2 bg-success hover:brightness-95 text-ink-inverse text-xs font-semibold rounded-md shadow-sm transition"
            >
              <Download className="w-4 h-4" />
              <span>Baixar Planilha XLSX ({competencia.nome})</span>
            </a>
          </div>
        </div>

        {/* Download Official Template */}
        <div className="bg-surface p-5 rounded-lg border border-line shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-accent-soft text-accent-ink flex items-center justify-center">
              <FileCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink">
                Modelo Padronizado de Lançamento
              </h3>
              <p className="text-xs text-ink-muted">
                Planilha Modelo para preenchimento externo
              </p>
            </div>
          </div>
          <p className="text-xs text-ink-muted">
            Baixe o modelo com as colunas corretas para preenchimento de produção semanal pelas unidades de saúde.
          </p>
          <div className="pt-2">
            <a
              href="/api/export/template"
              download
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold rounded-full shadow-sm transition"
            >
              <Download className="w-4 h-4" />
              <span>Baixar Modelo Oficial (.XLSX)</span>
            </a>
          </div>
        </div>
      </div>

      {/* Import Section with Dropzone, Preview and Validation */}
      <div className="bg-surface rounded-lg p-5 border border-line shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-ink flex items-center gap-2">
          <Upload className="w-4 h-4 text-accent-ink" />
          <span>Importar Produção de Planilha (XLSX ou CSV)</span>
        </h3>

        {importSuccess && (
          <div className="p-4 bg-success-soft rounded-md text-xs text-success flex items-center gap-2 border border-success/30">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-success" />
            <span>{importSuccess}</span>
          </div>
        )}

        {/* File Dropzone */}
        <div className="border-2 border-dashed border-line rounded-lg p-6 text-center hover:bg-surface-sunken transition">
          <Upload className="w-8 h-8 text-ink-subtle mx-auto mb-2" />
          <p className="text-xs font-bold text-ink">
            Arraste e solte o arquivo XLSX ou CSV aqui
          </p>
          <p className="text-[11px] text-ink-subtle mt-1">
            Ou clique no botão abaixo para selecionar do seu computador
          </p>
          <label className="mt-3 inline-block cursor-pointer px-4 py-2 bg-surface-sunken hover:bg-line text-ink rounded-md text-xs font-semibold transition border border-line">
            Selecionar Planilha...
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
          {importFile && (
            <div className="mt-2 text-xs font-semibold text-accent-ink">
              Arquivo carregado: {importFile.name} ({(importFile.size / 1024).toFixed(1)} KB)
            </div>
          )}
        </div>

        {/* Validation issues banner if any */}
        {validationIssues.length > 0 && (
          <div className="p-4 bg-warning-soft rounded-md text-xs text-warning border border-warning/30 space-y-1">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="w-4 h-4 text-warning" />
              <span>Inconsistências encontradas ({validationIssues.length}):</span>
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-[11px]">
              {validationIssues.slice(0, 5).map((iss, i) => (
                <li key={i}>{iss}</li>
              ))}
              {validationIssues.length > 5 && <li>... e mais {validationIssues.length - 5} pendências.</li>}
            </ul>
          </div>
        )}

        {/* Preview Table */}
        {previewRows.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Prévia da Importação ({previewRows.length} linhas analisadas)
              </h4>
              <button
                disabled={importing}
                onClick={handleConfirmImport}
                className="flex items-center gap-1.5 px-4 py-2 bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold rounded-full shadow-sm transition disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{importing ? 'Gravando dados...' : 'Confirmar Gravação Definitiva'}</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-line rounded-md">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-sunken text-ink-muted font-semibold border-b border-line">
                  <tr>
                    <th className="p-2.5">Linha</th>
                    <th className="p-2.5">Profissional</th>
                    <th className="p-2.5">Unidade</th>
                    <th className="p-2.5">Atividade</th>
                    <th className="p-2.5 text-center">População (ACS)</th>
                    <th className="p-2.5 text-center">Prod S1</th>
                    <th className="p-2.5 text-center">Prod S2</th>
                    <th className="p-2.5 text-center">Prod S3</th>
                    <th className="p-2.5 text-center">Prod S4</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {previewRows.slice(0, 20).map((r, i) => (
                    <tr key={i} className={r.valido ? 'hover:bg-surface-sunken/50' : 'bg-danger-soft/50'}>
                      <td className="p-2.5 text-ink-subtle font-mono">{r.linha}</td>
                      <td className="p-2.5 font-bold text-ink">{r.profissional}</td>
                      <td className="p-2.5 text-ink-muted">{r.unidade}</td>
                      <td className="p-2.5 font-medium text-ink">{r.atividade}</td>
                      <td className="p-2.5 text-center font-bold text-success">{r.populacaoAcs ?? '-'}</td>
                      <td className="p-2.5 text-center">{r.prodS1 ?? '-'}</td>
                      <td className="p-2.5 text-center">{r.prodS2 ?? '-'}</td>
                      <td className="p-2.5 text-center">{r.prodS3 ?? '-'}</td>
                      <td className="p-2.5 text-center">{r.prodS4 ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {previewRows.length > 20 && (
              <p className="text-[11px] text-ink-subtle text-center">
                Exibindo as primeiras 20 linhas de {previewRows.length}.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
