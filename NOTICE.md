# Source and asset notices

Original IfTomorrow code and illustrations are under the MIT licence in LICENSE. The model and runtime retain separate licences. Preserve the notices under dist/ai when redistributing or deploying.

- [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) supplies the quantised ONNX model and BERT WordPiece vocabulary, based on [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2). Apache 2.0. The downloaded files are unmodified. See dist/ai/Apache-2.0.txt.
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime/tree/v1.22.0) 1.22.0 by Microsoft Corporation. MIT. The WASM module and its two JavaScript loader files are copied unchanged from the pinned npm package. See dist/ai/ORT-LICENSE.txt.
- jsdom and Prettier are development dependencies. The tests import the npm copy of ONNX Runtime. Only the static assets in dist are necessary at runtime.

Model origin paths under the Xenova repository are onnx/model_quantized.onnx and vocab.txt. Verify SHA-256 before replacing them.

| Asset | SHA-256 |
| --- | --- |
| model_quantized.onnx | afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1 |
| vocab.txt | 07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3 |
