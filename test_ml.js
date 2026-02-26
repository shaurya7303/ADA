import { RandomForestRegression, RandomForestClassifier } from 'ml-random-forest';
import fs from 'fs';

try {
    const X_train = [[1], [2], [3], [4]];
    const y_train = [1, 2, 3, 4];
    const options = {
        seed: 42,
        maxFeatures: X_train[0].length,
        replacement: true,
        useOobError: false,
        nEstimators: 20
    };
    const model = new RandomForestRegression(options);
    model.train(X_train, y_train);
    fs.writeFileSync('error.txt', "Success");
} catch (e) {
    fs.writeFileSync('error.txt', e.stack);
}
