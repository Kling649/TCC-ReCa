-- =====================================================================
-- TCC-Res 3.5 — categoria dos pratos (ordem do cardápio do restaurante)
-- Sequência: Carne do dia, Opção vegana, Guarnição, Arroz, Arroz integral,
-- Feijão, Salada, Refresco, Sobremesa. Pratos sem categoria ficam em "Outros" (no fim).
-- =====================================================================

ALTER TABLE Pratos ADD COLUMN categoria TEXT NOT NULL DEFAULT 'Outros'
  CHECK (categoria IN ('Carne do dia', 'Opção vegana', 'Guarnição', 'Arroz', 'Arroz integral',
                       'Feijão', 'Salada', 'Refresco', 'Sobremesa', 'Outros'));

-- Classificação inicial dos pratos já cadastrados (a nutricionista pode alterar em "Editar prato").
UPDATE Pratos SET categoria = 'Carne do dia'  WHERE nome IN ('Bife à Milanesa', 'Carne de Panela', 'Estrogonofe');
UPDATE Pratos SET categoria = 'Opção vegana'  WHERE nome IN ('Lasanha Vegana', 'Carne de Soja', 'Lentilha');
UPDATE Pratos SET categoria = 'Guarnição'     WHERE nome IN ('Batata Frita', 'Farofa', 'Purê');
UPDATE Pratos SET categoria = 'Arroz'         WHERE nome = 'Arroz';
UPDATE Pratos SET categoria = 'Feijão'        WHERE nome = 'Arroz com Feijão';
UPDATE Pratos SET categoria = 'Salada'        WHERE nome = 'Salada de Alface';
