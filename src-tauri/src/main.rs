// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

/// A pure, deterministic hash function.
/// This guarantees that a specific global coordinate (X, Y) will ALWAYS 
/// be a mine or ALWAYS be safe for a given seed, regardless of chunk boundaries.
/// If a safe_zone is provided, it forces a 3x3 safe area around that coordinate.
fn is_mine_raw(global_r: i32, global_c: i32, seed: u32, density: f64, safe_zone: Option<(i32, i32)>) -> bool {
    // Force a 3x3 safe area around the first click!
    if let Some((sr, sc)) = safe_zone {
        if (global_r - sr).abs() <= 1 && (global_c - sc).abs() <= 1 {
            return false;
        }
    }

    // Fast pseudo-random hash combining coordinates and seed
    let mut hash = seed.wrapping_add((global_r as u32).wrapping_mul(374761393));
    hash = hash.wrapping_add((global_c as u32).wrapping_mul(668265263));
    hash = (hash ^ (hash >> 13)).wrapping_mul(1274126177);
    hash = hash ^ (hash >> 16);
    
    let normalized = (hash as f64) / (u32::MAX as f64);
    normalized < density
}

/// A single cell returned to the frontend.
#[derive(serde::Serialize)]
pub struct CellData {
    pub row: i32,
    pub col: i32,
    pub is_mine: bool,
    pub adjacent_mines: u8,
}

/// Generate one chunk of `chunk_size × chunk_size` cells.
#[tauri::command]
fn generate_chunk(
    chunk_row: i32,
    chunk_col: i32,
    global_seed: u32,
    chunk_size: usize,
    mine_density: f64,
    safe_zone: Option<(i32, i32)>,
) -> Vec<CellData> {
    let passes = 3;
    // We need 1 pad for adjacency, plus 1 pad for EACH fixup pass.
    let pad = passes + 1; 
    let region = chunk_size + pad * 2;

    // ── 1. Generate raw mine grid (Cone of Influence) ─────────────────────
    let mut mines = vec![vec![false; region]; region];
    for r in 0..region {
        for c in 0..region {
            let global_r = chunk_row * (chunk_size as i32) + (r as i32) - (pad as i32);
            let global_c = chunk_col * (chunk_size as i32) + (c as i32) - (pad as i32);
            mines[r][c] = is_mine_raw(global_r, global_c, global_seed, mine_density, safe_zone);
        }
    }

    // ── 2. No-guess fixup (Deterministic across chunks) ───────────────────
    // We shrink the editable area by 1 on each pass. This ensures that the 
    // fixup at the edge of Chunk A exactly matches the fixup at the edge of Chunk B.
    for pass in 0..passes {
        let mut next_mines = mines.clone();
        let start = pass + 1;
        let end = region - start;
        
        for r in start..end {
            for c in start..end {
                if !mines[r][c] {
                    continue;
                }
                
                let mut mine_neighbours = 0u8;
                let mut safe_neighbours = 0u8;
                
                for dr in -1i32..=1 {
                    for dc in -1i32..=1 {
                        if dr == 0 && dc == 0 { continue; }
                        if mines[(r as i32 + dr) as usize][(c as i32 + dc) as usize] {
                            mine_neighbours += 1;
                        } else {
                            safe_neighbours += 1;
                        }
                    }
                }
                
                // Remove mines that create a dead-end pocket
                if safe_neighbours == 1 && mine_neighbours >= 2 {
                    next_mines[r][c] = false;
                }
            }
        }
        mines = next_mines;
    }

    // ── 3. Count adjacency and slice the real chunk ───────────────────────
    let mut cells = Vec::with_capacity(chunk_size * chunk_size);
    
    for r in 0..chunk_size {
        for c in 0..chunk_size {
            let local_r = r + pad;
            let local_c = c + pad;
            let is_mine = mines[local_r][local_c];
            
            let mut adjacent_mines = 0u8;
            if !is_mine {
                for dr in -1i32..=1 {
                    for dc in -1i32..=1 {
                        if dr == 0 && dc == 0 { continue; }
                        if mines[(local_r as i32 + dr) as usize][(local_c as i32 + dc) as usize] {
                            adjacent_mines += 1;
                        }
                    }
                }
            }
            
            cells.push(CellData {
                row: chunk_row * chunk_size as i32 + r as i32,
                col: chunk_col * chunk_size as i32 + c as i32,
                is_mine,
                adjacent_mines,
            });
        }
    }

    cells
}

/// Validate that a proposed chunk has no obvious 50/50 traps.
#[tauri::command]
fn validate_chunk(cells: Vec<Vec<bool>>, chunk_size: usize) -> Vec<(usize, usize)> {
    let mut ambiguous = Vec::new();
    for r in 0..chunk_size {
        for c in 0..chunk_size {
            if !cells[r][c] {
                continue;
            }
            let mut safe_count = 0u8;
            let mut mine_count = 0u8;
            for dr in -1i32..=1 {
                for dc in -1i32..=1 {
                    if dr == 0 && dc == 0 { continue; }
                    let nr = r as i32 + dr;
                    let nc = c as i32 + dc;
                    if nr < 0 || nc < 0 || nr >= chunk_size as i32 || nc >= chunk_size as i32 {
                        continue;
                    }
                    if cells[nr as usize][nc as usize] {
                        mine_count += 1;
                    } else {
                        safe_count += 1;
                    }
                }
            }
            if safe_count == 1 && mine_count >= 2 {
                ambiguous.push((r, c));
            }
        }
    }
    ambiguous
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![generate_chunk, validate_chunk])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}