import os

# Configuración
OUTPUT_FILE = "proyecto_nextjs_unificado.txt"
DIRECTORIO_RAIZ = "." # El punto significa la carpeta actual donde ejecutas el script

# Extensiones de archivos típicos en Next.js que queremos que la IA lea
EXTENSIONES_PERMITIDAS = (
    '.ts', '.tsx', '.js', '.jsx', 
    '.css', '.scss', '.json', '.md'
)

# Carpetas a ignorar (¡MUY IMPORTANTE para no saturar a la IA ni crear un archivo gigante!)
CARPETAS_IGNORADAS = {
    'node_modules', '.next', '.git', 
    'dist', 'build', '.turbo', 'coverage'
}

# Archivos específicos a ignorar (archivos gigantes de dependencias o variables de entorno)
ARCHIVOS_IGNORADOS = {
    'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 
    OUTPUT_FILE, '.env', '.env.local' # Se omiten los .env por seguridad
}

def unificar_codigo():
    with open(OUTPUT_FILE, "w", encoding="utf-8") as outfile:
        outfile.write(f"--- INICIO DE PROYECTO NEXT.JS COMPLETO ---\n")
        outfile.write(f"Este archivo contiene el código fuente relevante del proyecto Next.js.\n\n")

        for root, dirs, files in os.walk(DIRECTORIO_RAIZ):
            # Modificamos la lista 'dirs' en su lugar para que os.walk NO entre en las carpetas ignoradas
            dirs[:] = [d for d in dirs if d not in CARPETAS_IGNORADAS]

            for file in files:
                # Verificar que el archivo tenga la extensión correcta y no esté en la lista de ignorados
                if file.endswith(EXTENSIONES_PERMITIDAS) and file not in ARCHIVOS_IGNORADOS:
                    ruta_completa = os.path.join(root, file)
                    
                    print(f"Procesando: {ruta_completa}")
                    
                    # Separadores visuales para la IA
                    outfile.write("="*60 + "\n")
                    outfile.write(f"ARCHIVO: {ruta_completa}\n")
                    outfile.write("="*60 + "\n\n")
                    
                    try:
                        # errors="replace" evita que el script falle si encuentra un carácter extraño
                        with open(ruta_completa, "r", encoding="utf-8", errors="replace") as infile:
                            outfile.write(infile.read())
                    except Exception as e:
                        outfile.write(f"-- [ERROR AL LEER ARCHIVO]: {e}\n")
                    
                    outfile.write("\n\n" + "-"*40 + " FIN DE ARCHIVO " + "-"*40 + "\n\n")

        outfile.write(f"--- FIN DEL PROYECTO ---")

if __name__ == "__main__":
    unificar_codigo()
    print(f"\n¡Listo! Todo el código se ha guardado en: {OUTPUT_FILE}")