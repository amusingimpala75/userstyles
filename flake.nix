{
  description = "Puppeteer-based tools for webpage interaction and CSS manipulation";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-parts.url = "github:hercules-ci/flake-parts";
  };

  outputs = inputs @ { flake-parts, ... }:
    flake-parts.lib.mkFlake { inherit inputs; } {
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      
      perSystem = { config, lib, self', inputs', pkgs, system, ... }: {
        packages = {
          default = self'.packages.webpage-tools;
          
          webpage-tools = pkgs.buildNpmPackage {
            pname = "webpage-tools";
            version = "0.1.0";
            
            src = ./.;
            
            npmDepsHash = "sha256-feBRPqkYjNZUTBH5KKR8oZNsca5maZuaNxAHYw3j7Ew=";
            
            dontNpmBuild = true;
            
            # Puppeteer needs chromium
            buildInputs = [ pkgs.chromium ];
            
            nativeBuildInputs = [ pkgs.makeWrapper ];
            
            # Set environment variables for Puppeteer to use system chromium
            PUPPETEER_SKIP_CHROMIUM_DOWNLOAD = "1";
            PUPPETEER_EXECUTABLE_PATH = "${pkgs.chromium}/bin/chromium";
            
            installPhase = ''
              runHook preInstall
              
              mkdir -p $out/bin
              mkdir -p $out/lib/node_modules/webpage-tools
              
              # Copy package files
              cp -r node_modules $out/lib/node_modules/webpage-tools/
              cp -r tools $out/lib/node_modules/webpage-tools/
              cp package.json $out/lib/node_modules/webpage-tools/
              
              # Create wrapper scripts for each tool
              for tool in $out/lib/node_modules/webpage-tools/tools/*.js; do
                toolname=$(basename "$tool" .js)
                makeWrapper ${pkgs.nodejs}/bin/node $out/bin/$toolname \
                  --add-flags "$tool" \
                  --set PUPPETEER_EXECUTABLE_PATH "${pkgs.chromium}/bin/chromium"
              done
              
              runHook postInstall
            '';
            
            meta = with pkgs.lib; {
              description = "Puppeteer-based tools for webpage interaction and CSS manipulation";
              license = licenses.mit;
              platforms = platforms.unix;
            };
          };
        };
        
        devShells.default = pkgs.mkShell {
          buildInputs = with pkgs; [
            nodejs
            nodePackages.npm
            chromium
          ];
          
          shellHook = ''
            export PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=1
            export PUPPETEER_EXECUTABLE_PATH="${pkgs.chromium}/bin/chromium"
            echo "Puppeteer development environment loaded"
            echo "Chromium path: $PUPPETEER_EXECUTABLE_PATH"
          '';
        };
      };
    };
}
