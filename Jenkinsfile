pipeline {
    agent { label 'navia-local' }
    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        timestamps()
        timeout(time: 120, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '10'))
    }
    parameters {
        choice(name: 'RUN_MODE', choices: ['SMOKE', 'ANDROID', 'MONITORING', 'FULL'], description: 'Select automation coverage')
    }
    stages {
        stage('Checkout') {
            steps {
                deleteDir()
                checkout scm
                bat 'git log -1 --oneline'
            }
        }
        stage('Tools and dependencies') {
            steps {
                bat '''@echo off
java -version || exit /b 1
node -v || exit /b 1
call npm -v || exit /b 1
git --version || exit /b 1
call npm ci || exit /b 1
call npm run typecheck || exit /b 1
'''
            }
        }
        
stage('Monitoring') {
    when {
        expression {
            params.RUN_MODE in ['SMOKE', 'MONITORING', 'FULL']
        }
    }
    steps {
        catchError(buildResult: 'FAILURE', stageResult: 'FAILURE', catchInterruptions: false) {
            withCredentials([file(credentialsId: 'navia-env-file', variable: 'NAVIA_ENV_FILE')]) {
                script {
                    try {
                        bat '''@echo off
copy /Y "%NAVIA_ENV_FILE%" .env >nul || exit /b 1
wsl --list --verbose || exit /b 1
node -e "require('dotenv').config({quiet:true}); const e=process.env; if(!e.GRAFANA_TOKEN)throw Error('Grafana token missing'); const x=require('node:child_process'); x.execFileSync('wsl.exe',['--distribution',e.WSL_DISTRO||'Ubuntu','--exec','python3','monitoring/scripts/runLinuxCommand.py','-','15','pwd'],{stdio:'inherit',timeout:30000}); console.log('WSL workspace preflight passed')" || exit /b 1
'''
                        bat(params.RUN_MODE == 'SMOKE' ? 'npm run test:monitoring:smoke' : 'npm run test:monitoring')
                    } finally {
                        bat '@echo off\nif exist .env del /f /q .env\nif exist .env exit /b 1'
                    }
                }
            }
        }
    }
}

        stage('Monitoring') {
            when { expression { params.RUN_MODE in ['SMOKE', 'MONITORING', 'FULL'] } }
            steps {
                catchError(buildResult: 'FAILURE', stageResult: 'FAILURE', catchInterruptions: false) {
                    withCredentials([file(credentialsId: 'navia-env-file', variable: 'NAVIA_ENV_FILE')]) {
                        try {
                            bat '''@echo off
copy /Y "%NAVIA_ENV_FILE%" .env >nul || exit /b 1
wsl --list --verbose || exit /b 1
node -e "require('dotenv').config({quiet:true}); const e=process.env; if(!e.GRAFANA_TOKEN)throw Error('Grafana token missing'); const x=require('node:child_process'); x.execFileSync('wsl.exe',['--distribution',e.WSL_DISTRO||'Ubuntu','--exec','python3','monitoring/scripts/runLinuxCommand.py','-','15','pwd'],{stdio:'inherit',timeout:30000}); console.log('WSL workspace preflight passed')" || exit /b 1
'''
                            script {
                                bat(params.RUN_MODE == 'SMOKE' ? 'npm run test:monitoring:smoke' : 'npm run test:monitoring')
                            }
                        } finally {
                            bat '@echo off\nif exist .env del /f /q .env\nif exist .env exit /b 1'
                        }
                    }
                }
            }
        }
        stage('Reports') {
            steps {
                script {
                    if (fileExists('allure-results')) {
                        catchError(buildResult: 'FAILURE', stageResult: 'FAILURE', catchInterruptions: false) {
                            bat 'npm run report:android'
                        }
                    }
                    if (fileExists('allure-results-monitoring')) {
                        catchError(buildResult: 'FAILURE', stageResult: 'FAILURE', catchInterruptions: false) {
                            bat 'npm run report:monitoring'
                        }
                    }
                }
            }
        }
    }
    post {
        always {
            bat '@echo off\nif exist .env del /f /q .env\nif exist .env exit /b 1'
            archiveArtifacts artifacts: 'allure-report-android/**,allure-report-monitoring/**,playwright-report-monitoring/**,allure-results/**,allure-results-monitoring/**,test-results-monitoring/**,evidence/android/**', allowEmptyArchive: true
        }
    }
}
