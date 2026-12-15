.PHONY: build test demo grafico serve assets check clean

build:
	./bin/ara601 --version

test:
	node --test tests/*.test.ts

demo:
	./bin/ara601 demo

grafico:
	./bin/ara601 grafico > assets/grafico.svg

serve:
	./bin/ara601 serve

assets:
	python3 tools/gerar_assets.py

check: test
	./bin/ara601 grafico > /tmp/ara601-grafico-check.svg
	diff assets/grafico.svg /tmp/ara601-grafico-check.svg
	./bin/ara601 demo > /dev/null

clean:
	rm -rf node_modules dist
