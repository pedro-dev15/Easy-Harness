# Instruções para agentes

## Integrated Pipeline Maintenance

1. Mantenha um comando integrado do Easy Harness que execute Repository Scanner, Harness Analyzer e Improvement Planner.
2. Quando um novo componente for incorporado ao fluxo principal, atualize o script integrado para incluí-lo quando apropriado.
3. Reflita alterações nos contratos entre componentes no pipeline e nos testes correspondentes.
4. Preserve a ordem correta de execução dos componentes.
5. Mantenha os testes individuais e integrados do fluxo.
6. Não ignore falhas de etapas anteriores nem apresente relatórios finais como se o pipeline tivesse sido bem-sucedido após uma falha.
7. Mantenha os relatórios e arquivos JSON consistentes com as responsabilidades de cada componente.
8. Preserve o funcionamento dos modos isolados existentes ao adicionar funcionalidades ao fluxo integrado.
