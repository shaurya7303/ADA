import * as ss from 'simple-statistics';
import { RandomForestRegression, RandomForestClassifier } from 'ml-random-forest';
import MultivariateLinearRegression from 'ml-regression-multivariate-linear';
import { DecisionTreeRegression, DecisionTreeClassifier } from 'ml-cart';
import { calculateGlobalFeatureImpact } from './explainability';

// Fallback for LogisticRegression if ml-logistic-regression doesn't load nicely in ESM
// We'll use a basic implementation or just rely on RF and DT for now, but let's try to import it.
// ml-logistic-regression usually requires matrix inputs.
import LogisticRegression from 'ml-logistic-regression';
import { Matrix } from 'ml-matrix';

class AutoML {
    constructor() {
        this.results = [];
    }

    /**
     * Entry point for the AutoML Pipeline
     */
    runProtocol(X, y, featureNames) {
        this.results = [];

        if (X.length < 10) return null; // Too small for 5-fold CV

        const uniqueTargets = new Set(y).size;
        const isClassification = uniqueTargets < 10 || typeof y[0] === 'string';

        // Ensure y is strictly numeric for modeling
        let yNum = y;
        let classMap = {};
        if (isClassification && typeof y[0] === 'string') {
            const unique = [...new Set(y)];
            unique.forEach((v, i) => classMap[v] = i);
            yNum = y.map(v => classMap[v]);
        }

        // Ensure X is numeric
        let XNum = X.map(row => row.map(v => Number(v) || 0));

        let evaluation;
        if (isClassification) {
            evaluation = this._runClassificationTournament(XNum, yNum, featureNames);
            evaluation.type = 'Classification';
            if (Object.keys(classMap).length > 0) evaluation.classMap = classMap;
        } else {
            evaluation = this._runRegressionTournament(XNum, yNum, featureNames);
            evaluation.type = 'Regression';
        }

        return evaluation;
    }

    _createFolds(X, y, k = 5) {
        const foldSize = Math.floor(X.length / k);
        const folds = [];

        // Simple strat/KF split. Need array of indices to shuffle.
        let indices = Array.from({ length: X.length }, (_, i) => i);
        // Shuffle (Fisher-Yates)
        for (let i = indices.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [indices[i], indices[j]] = [indices[j], indices[i]];
        }

        for (let i = 0; i < k; i++) {
            const testIndices = i === k - 1 ? indices.slice(i * foldSize) : indices.slice(i * foldSize, (i + 1) * foldSize);
            const trainIndices = indices.filter(idx => !testIndices.includes(idx));

            folds.push({
                X_train: trainIndices.map(idx => X[idx]),
                y_train: trainIndices.map(idx => y[idx]),
                X_test: testIndices.map(idx => X[idx]),
                y_test: testIndices.map(idx => y[idx])
            });
        }
        return folds;
    }

    _evaluateClassification(y_true, y_pred) {
        let correct = 0;
        let tp = 0, fp = 0, fn = 0; // Rough proxy for F1 (binary avg macro)

        for (let i = 0; i < y_true.length; i++) {
            if (y_true[i] === y_pred[i]) correct++;
            // Simplistic binary F1 proxy calculation
            if (y_true[i] === 1 && y_pred[i] === 1) tp++;
            if (y_true[i] === 0 && y_pred[i] === 1) fp++;
            if (y_true[i] === 1 && y_pred[i] === 0) fn++;
        }

        const accuracy = correct / y_true.length;
        let f1 = 0;
        if (tp + fp > 0 && tp + fn > 0) {
            const precision = tp / (tp + fp);
            const recall = tp / (tp + fn);
            if (precision + recall > 0) f1 = 2 * (precision * recall) / (precision + recall);
        } else {
            f1 = accuracy; // Fallback for multi-class simplification
        }

        return { accuracy, f1 };
    }

    _evaluateRegression(y_true, y_pred) {
        if (y_true.length === 0) return { r2: 0, mse: 0 };

        const y_mean = ss.mean(y_true);
        let ss_res = 0;
        let ss_tot = 0;
        let sq_err = 0;

        for (let i = 0; i < y_true.length; i++) {
            ss_res += Math.pow(y_true[i] - y_pred[i], 2);
            ss_tot += Math.pow(y_true[i] - y_mean, 2);
            sq_err += Math.pow(y_true[i] - y_pred[i], 2);
        }

        const r2 = ss_tot === 0 ? 0 : 1 - (ss_res / ss_tot);
        const mse = sq_err / y_true.length;

        return { r2: r2 < -1 ? -1 : r2, mse }; // Clamp R2 to -1 for display logic
    }

    _runClassificationTournament(X, y, featureNames) {
        const folds = this._createFolds(X, y, 5);
        let models = [
            { id: 'rf', name: 'Random Forest Classifier', accuracy: [], f1: [] },
            { id: 'dt', name: 'Decision Tree Classifier', accuracy: [], f1: [] },
            { id: 'lr', name: 'Logistic Regression', accuracy: [], f1: [] }
        ];

        for (const fold of folds) {
            // RF
            try {
                const rf = new RandomForestClassifier({
                    seed: 42,
                    maxFeatures: Math.max(1, Math.round(Math.sqrt(X[0].length))),
                    replacement: true, useOobError: false, nEstimators: 10
                });
                rf.train(fold.X_train, fold.y_train);
                const rfPreds = rf.predict(fold.X_test);
                const rfEval = this._evaluateClassification(fold.y_test, rfPreds);
                models[0].accuracy.push(rfEval.accuracy);
                models[0].f1.push(rfEval.f1);
            } catch (e) { }

            // DT
            try {
                const dt = new DecisionTreeClassifier();
                dt.train(fold.X_train, fold.y_train);
                const dtPreds = dt.predict(fold.X_test);
                const dtEval = this._evaluateClassification(fold.y_test, dtPreds);
                models[1].accuracy.push(dtEval.accuracy);
                models[1].f1.push(dtEval.f1);
            } catch (e) { }

            // LR
            try {
                const xMat = new Matrix(fold.X_train);
                const yMat = Matrix.columnVector(fold.y_train);
                const lr = new LogisticRegression({ numSteps: 1000, learningRate: 0.01 });
                lr.train(xMat, yMat);
                const xTestMat = new Matrix(fold.X_test);
                const lrPreds = lr.predict(xTestMat).to1DArray();
                // Ensure preds are rounded to classes
                const classPreds = lrPreds.map(p => Math.round(p));
                const lrEval = this._evaluateClassification(fold.y_test, classPreds);
                models[2].accuracy.push(lrEval.accuracy);
                models[2].f1.push(lrEval.f1);
            } catch (e) { }
        }

        // Aggregate 
        models.forEach(m => {
            m.avgAccuracy = m.accuracy.length ? ss.mean(m.accuracy) : 0;
            m.avgF1 = m.f1.length ? ss.mean(m.f1) : 0;
        });

        // Filter valid models and sort by Accuracy
        const validModels = models.filter(m => m.accuracy.length > 0).sort((a, b) => b.avgAccuracy - a.avgAccuracy);
        if (validModels.length === 0) throw new Error("All Classification models failed to train.");

        const bestModel = validModels[0];

        // Ensure we pass the actual fitted model object from the final fold
        // (Note: To be fully rigorous, we would fit one final model on ALL data, but for browser speed we'll use the last fold's state or a fast recreation)
        // For simplicity in this native JS environment, we'll re-train a fast final model on the entire X and y array purely for Explainability.
        let explainModel;
        try {
            if (bestModel.id === 'rf') {
                explainModel = new RandomForestClassifier({ seed: 42, maxFeatures: Math.max(1, Math.round(Math.sqrt(X[0].length))), replacement: true, useOobError: false, nEstimators: 10 });
                explainModel.train(X, y);
            } else if (bestModel.id === 'dt') {
                explainModel = new DecisionTreeClassifier();
                explainModel.train(X, y);
            } else if (bestModel.id === 'lr') {
                explainModel = new LogisticRegression({ numSteps: 1000, learningRate: 0.01 });
                explainModel.train(new Matrix(X), Matrix.columnVector(y));
            }
        } catch (e) { }

        const globalFeatureImpact = explainModel ?
            calculateGlobalFeatureImpact({ model: explainModel, type: 'Classification' }, featureNames, y, X) :
            [];

        return {
            bestModelName: bestModel.name,
            bestModelId: bestModel.id,
            metric: { name: 'Accuracy', value: bestModel.avgAccuracy },
            secondaryMetric: { name: 'F1-Score', value: bestModel.avgF1 },
            comparison: validModels.map(m => ({
                name: m.name,
                primaryScore: m.avgAccuracy,
                secondaryScore: m.avgF1
            })),
            featureImportance: globalFeatureImpact.slice(0, Math.min(10, featureNames.length))
        };
    }

    _runRegressionTournament(X, y, featureNames) {
        const folds = this._createFolds(X, y, 5);
        let models = [
            { id: 'rf', name: 'Random Forest Regressor', r2: [], mse: [] },
            { id: 'dt', name: 'Decision Tree Regressor', r2: [], mse: [] },
            { id: 'lr', name: 'Multivariate Linear Regression', r2: [], mse: [] }
        ];

        for (const fold of folds) {
            // RF
            try {
                const rf = new RandomForestRegression({
                    seed: 42,
                    maxFeatures: Math.max(1, Math.round(Math.sqrt(X[0].length))),
                    replacement: true, useOobError: false, nEstimators: 10
                });
                rf.train(fold.X_train, fold.y_train);
                const rfPreds = rf.predict(fold.X_test);
                const rfEval = this._evaluateRegression(fold.y_test, rfPreds);
                models[0].r2.push(rfEval.r2);
                models[0].mse.push(rfEval.mse);
            } catch (e) { }

            // DT
            try {
                const dt = new DecisionTreeRegression();
                dt.train(fold.X_train, fold.y_train);
                const dtPreds = dt.predict(fold.X_test);
                const dtEval = this._evaluateRegression(fold.y_test, dtPreds);
                models[1].r2.push(dtEval.r2);
                models[1].mse.push(dtEval.mse);
            } catch (e) { }

            // Linear
            try {
                // Ensure matrix valid
                const yCols = fold.y_train.map(v => [v]);
                const lr = new MultivariateLinearRegression(fold.X_train, yCols);
                const lrPreds = lr.predict(fold.X_test).map(row => row[0]);
                const lrEval = this._evaluateRegression(fold.y_test, lrPreds);
                models[2].r2.push(lrEval.r2);
                models[2].mse.push(lrEval.mse);
            } catch (e) { }
        }

        // Aggregate 
        models.forEach(m => {
            m.avgR2 = m.r2.length ? ss.mean(m.r2) : 0;
            m.avgMSE = m.mse.length ? ss.mean(m.mse) : 0;
        });

        // Filter valid models and sort by R2
        const validModels = models.filter(m => m.r2.length > 0).sort((a, b) => b.avgR2 - a.avgR2);
        if (validModels.length === 0) throw new Error("All Regression models failed to train.");

        const bestModel = validModels[0];

        // Re-train a fast final model on all data for Explainability Permutations
        let explainModel;
        try {
            if (bestModel.id === 'rf') {
                explainModel = new RandomForestRegression({ seed: 42, maxFeatures: Math.max(1, Math.round(Math.sqrt(X[0].length))), replacement: true, useOobError: false, nEstimators: 10 });
                explainModel.train(X, y);
            } else if (bestModel.id === 'dt') {
                explainModel = new DecisionTreeRegression();
                explainModel.train(X, y);
            } else if (bestModel.id === 'lr') {
                const yCols = y.map(v => [v]);
                explainModel = new MultivariateLinearRegression(X, yCols);
            }
        } catch (e) { }

        const globalFeatureImpact = explainModel ?
            calculateGlobalFeatureImpact({ model: explainModel, type: 'Regression' }, featureNames, y, X) :
            [];

        return {
            bestModelName: bestModel.name,
            bestModelId: bestModel.id,
            metric: { name: 'R² Score', value: bestModel.avgR2 },
            secondaryMetric: { name: 'MSE', value: bestModel.avgMSE },
            comparison: validModels.map(m => ({
                name: m.name,
                primaryScore: m.avgR2,
                secondaryScore: m.avgMSE
            })),
            featureImportance: globalFeatureImpact.slice(0, Math.min(10, featureNames.length))
        };
    }
}

export default new AutoML();
